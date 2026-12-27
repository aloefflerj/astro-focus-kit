const MUSIC_CATEGORY = '10';
const PER_REQUEST = 50;
const MAX_REMEMBERED = 5000;

type Known = Record<string, boolean>;

export interface MusicDeps {
  readKnown(): Promise<Known>;
  writeKnown(known: Known): Promise<void>;
  fetch: typeof fetch;
  apiKey: string;
}

interface VideoList {
  items?: { id: string; snippet: { categoryId: string } }[];
}

/** Asks YouTube which videos are music, and remembers the answers. */
export function createMusicFinder(deps: MusicDeps) {
  let last: Promise<unknown> = Promise.resolve();

  async function ask(ids: string[]): Promise<Known> {
    const query = new URLSearchParams({
      part: 'snippet',
      fields: 'items(id,snippet/categoryId)',
      maxResults: String(PER_REQUEST),
      id: ids.join(','),
      key: deps.apiKey,
    });
    const response = await deps.fetch(
      `https://www.googleapis.com/youtube/v3/videos?${query}`
    );
    if (!response.ok) throw new Error(`YouTube answered ${response.status}`);
    const { items = [] } = (await response.json()) as VideoList;
    const music = new Set(
      items
        .filter(({ snippet }) => snippet.categoryId === MUSIC_CATEGORY)
        .map(({ id }) => id)
    );
    // Private and deleted videos are left out of the answer: they aren't music
    return Object.fromEntries(ids.map((id) => [id, music.has(id)]));
  }

  async function find(ids: string[]): Promise<string[]> {
    const known = await deps.readKnown();
    const missing = [...new Set(ids)].filter((id) => !(id in known));
    if (missing.length > 0) {
      const parts = [];
      for (let i = 0; i < missing.length; i += PER_REQUEST)
        parts.push(ask(missing.slice(i, i + PER_REQUEST)));
      Object.assign(known, ...(await Promise.all(parts)));
      const newest = Object.entries(known).slice(-MAX_REMEMBERED);
      await deps.writeKnown(Object.fromEntries(newest));
    }
    return ids.filter((id) => known[id]);
  }

  /** One at a time, so that two tabs don't ask for or overwrite the same ones. */
  return (ids: string[]): Promise<string[]> => {
    const result = last.then(() => find(ids));
    last = result.catch(() => {});
    return result;
  };
}
