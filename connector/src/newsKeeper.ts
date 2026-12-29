import type { Column, News, NewsItem } from '@afk/shared/news';
import { parseNews, type Found } from './newsReader';
import type { Source } from './newsSources';

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;
const OLDEST = 14 * DAY;
const PATIENCE = 8_000;
const PER_COLUMN = 5;
const perSource = (column: Column) => (column === 'people' ? 1 : 2);

// Feeds have the newest first. Reading all of a long one could take more than
// the 10 ms of work that Cloudflare's free plan allows.
const FEED_START = 48 * 1024;
const JSON_LIMIT = 256 * 1024;

interface Saved {
  triedAt: number;
  readAt: number | null;
  /** By the address of the source. */
  found: Record<string, Found[]>;
}

async function readStart(response: Response, limit: number): Promise<string> {
  const reader = response.body!.getReader();
  const decoder = new TextDecoder();
  let text = '';
  while (text.length < limit) {
    const { done, value } = await reader.read();
    if (done) return text;
    text += decoder.decode(value, { stream: true });
  }
  reader.cancel().catch(() => {});
  return text;
}

async function readSource({ url, format }: Source): Promise<Found[]> {
  const patience = new AbortController();
  const timer = setTimeout(
    () => patience.abort(new Error('It took too long')),
    PATIENCE
  );
  try {
    const response = await fetch(url, {
      signal: patience.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; feed reader)' },
    });
    if (!response.ok) {
      // Cloudflare allows only a few open connections at a time
      response.body?.cancel().catch(() => {});
      throw new Error(`It answered ${response.status}`);
    }
    const limit = format === 'feed' ? FEED_START : JSON_LIMIT;
    return parseNews(format, await readStart(response, limit));
  } finally {
    clearTimeout(timer);
  }
}

/** The same news for everyone, read again at most once an hour. */
export class NewsKeeper {
  private reading: Promise<Saved> | null = null;

  constructor(
    private readonly storage: DurableObjectStorage,
    private readonly sources: Source[],
    private readonly now: () => number = Date.now
  ) {}

  async latest(): Promise<News> {
    // One reading for all who ask meanwhile
    this.reading ??= this.refresh().finally(() => (this.reading = null));
    const { readAt, found } = await this.reading;
    return { readAt, columns: this.choose(found) };
  }

  private async refresh(): Promise<Saved> {
    const before = await this.storage.get<Saved>('news');
    const triedAt = this.now();
    if (before && triedAt - before.triedAt < HOUR) return before;

    let readAt = before?.readAt ?? null;
    const found: Saved['found'] = {};
    await Promise.all(
      this.sources.map(async (source) => {
        const { url, name } = source;
        try {
          const all = await readSource(source);
          if (all.length === 0) throw new Error('It had nothing to read');
          found[url] = all.sort((a, b) => b.at - a.at).slice(0, PER_COLUMN);
          readAt = triedAt;
        } catch (error) {
          console.warn(`Could not read the news of ${name}`, error);
          found[url] = before?.found[url] ?? [];
        }
      })
    );
    const saved = { triedAt, readAt, found };
    await this.storage.put('news', saved);
    return saved;
  }

  private choose(found: Saved['found']): News['columns'] {
    const now = this.now();
    const column = (wanted: Column): NewsItem[] =>
      this.sources
        .filter(({ column }) => column === wanted)
        .flatMap(({ name, url }) =>
          (found[url] ?? [])
            // Some are published with a date to come
            .filter(({ at }) => at > now - OLDEST && at < now + DAY)
            .slice(0, perSource(wanted))
            .map((item) => ({
              ...item,
              at: Math.min(item.at, now),
              source: name,
            }))
        )
        .sort((a, b) => b.at - a.at)
        .slice(0, PER_COLUMN);
    return {
      ai: column('ai'),
      tech: column('tech'),
      security: column('security'),
      people: column('people'),
    };
  }
}
