import { isShorts, videoIdOf, type MusicResponse } from '../youtube';

const RELATED = 'ytd-watch-next-secondary-results-renderer';
const PLAYLIST_ROW = 'ytd-playlist-panel-video-renderer';
/** What YouTube puts one video or playlist in. They can be inside each other. */
const ITEMS = [
  'yt-lockup-view-model',
  'ytd-rich-item-renderer',
  'ytd-video-renderer',
  'ytd-compact-video-renderer',
  'ytd-grid-video-renderer',
  'ytd-playlist-video-renderer',
  'ytd-radio-renderer',
  'ytd-compact-radio-renderer',
  'ytd-playlist-renderer',
  PLAYLIST_ROW,
].join();
const NEVER_SHOWN = [
  'ytd-reel-shelf-renderer',
  'ytd-rich-shelf-renderer[is-shorts]',
  'ytm-shorts-lockup-view-model',
  'ytm-shorts-lockup-view-model-v2',
  'ytd-guide-entry-renderer:has(a[title="Shorts"])',
  'ytd-mini-guide-entry-renderer[aria-label="Shorts"]',
  'ytd-channel-video-player-renderer',
  '.ytp-ce-element',
  '.ytp-endscreen-content',
  '.ytp-fullscreen-grid',
  '.ytp-suggestion-set',
].join();

const CSS = `
html[data-afk] :is(${NEVER_SHOWN}),
html[data-afk] :is(${ITEMS}):not([data-afk-music]),
html[data-afk-enough] :is(ytd-browse, ytd-search, ${RELATED}) ytd-continuation-item-renderer {
  display: none !important;
}
html[data-afk='checking'] #movie_player { visibility: hidden !important; }
`;

/** After hiding this many, a page stops loading more: every page asks YouTube again. */
const ENOUGH_HIDDEN = 200;
const RETRY_MS = 3_000;
/** How long YouTube has to show the playlist, or to go to the next video. */
const PATIENCE_MS = 8_000;
const PLAYED_KEY = 'afk-played';

export interface FilterDeps {
  /** The address to send a page to when it is blocked now, or null when it isn't. */
  blockPageFor(url: string): string | null;
  findMusic(ids: string[]): Promise<MusicResponse>;
  leave(url: string): void;
}

/** Shows only music on YouTube. `update` runs whenever something may have changed. */
export function createYouTubeFilter(deps: FilterDeps) {
  const root = document.documentElement;
  const known = new Map<string, boolean>();
  let asking = false;
  let retryAt = 0;
  /** The page being looked at, and since when its video is known not to be music. */
  let page = '';
  let rejectedAt: number | null = null;
  let failures = 0;
  let acted = false;
  /** Whether music was played before in this tab, so the next video came by itself. */
  let playing = false;
  let suggestions: string[] = [];

  const style = document.createElement('style');
  style.textContent = CSS;
  root.append(style);

  /** The video of a card. Undefined when there is none, null for a list without one. */
  function idOf(item: Element): string | null | undefined {
    const link = item.querySelector<HTMLAnchorElement>('a[href*="/watch?"]');
    if (link) return videoIdOf(link.href) ?? undefined;
    return item.querySelector('a[href^="/playlist?"]') ? null : undefined;
  }

  function markItems(): Set<string> {
    const unknown = new Set<string>();
    let hidden = 0;
    for (const item of document.querySelectorAll(ITEMS)) {
      const id = idOf(item);
      if (id && !known.has(id)) unknown.add(id);
      const shown = id === null || (id !== undefined && known.get(id) === true);
      item.toggleAttribute('data-afk-music', shown);
      if (id && known.get(id) === false) hidden++;
    }
    if (hidden >= ENOUGH_HIDDEN) root.setAttribute('data-afk-enough', '');
    return unknown;
  }

  async function ask(ids: string[]) {
    asking = true;
    const music = await deps.findMusic(ids).catch(() => null);
    asking = false;
    if (music) {
      for (const id of ids) known.set(id, music.includes(id));
      failures = 0;
    } else {
      failures++;
      retryAt = Date.now() + RETRY_MS;
    }
    update();
  }

  const played = (): string[] =>
    JSON.parse(sessionStorage.getItem(PLAYED_KEY) ?? '[]') as string[];

  function whileMusicPlays(id: string) {
    playing = true;
    const before = played();
    if (before.at(-1) !== id) {
      const latest = [...before.filter((other) => other !== id), id];
      sessionStorage.setItem(PLAYED_KEY, JSON.stringify(latest.slice(-50)));
    }
    suggestions = [...document.querySelectorAll(`${RELATED} [data-afk-music]`)]
      .map(idOf)
      .filter((other): other is string => !!other && other !== id);
  }

  function leave(url: string) {
    acted = true;
    deps.leave(url);
  }

  /** Where to go when nothing else can be played. */
  const giveUp = (blockPage: string) => leave(playing ? '/' : blockPage);

  function skipInPlaylist(id: string, blockPage: string) {
    const rows = [...document.querySelectorAll(PLAYLIST_ROW)];
    const selected = rows.findIndex((row) => row.hasAttribute('selected'));
    const current =
      selected >= 0 && idOf(rows[selected]) === id
        ? selected
        : rows.findIndex((row) => idOf(row) === id);
    const waited = Date.now() - rejectedAt! >= PATIENCE_MS;
    if (current < 0) {
      if (waited) giveUp(blockPage);
      return;
    }
    for (const row of rows.slice(current + 1)) {
      const next = idOf(row);
      if (!next || known.get(next) === false) continue;
      if (!known.has(next)) {
        if (waited) giveUp(blockPage);
        return; // it is being checked
      }
      acted = true;
      row.querySelector<HTMLAnchorElement>('a[href*="/watch?"]')!.click();
      return;
    }
    giveUp(blockPage);
  }

  function reject(id: string, blockPage: string) {
    rejectedAt ??= Date.now();
    if (acted) {
      // The click did nothing
      if (Date.now() - rejectedAt >= 2 * PATIENCE_MS) {
        rejectedAt = Infinity;
        deps.leave(blockPage);
      }
      return;
    }
    if (new URL(location.href).searchParams.has('list'))
      return skipInPlaylist(id, blockPage);
    const before = played();
    const next = suggestions.find((other) => !before.includes(other));
    if (playing && next) leave(`/watch?v=${next}`);
    else giveUp(blockPage);
  }

  function update() {
    const url = location.href;
    if (url !== page) {
      page = url;
      rejectedAt = null;
      acted = false;
      failures = 0;
      root.removeAttribute('data-afk-enough');
    }

    const blockPage = deps.blockPageFor(url);
    if (blockPage === null) {
      root.removeAttribute('data-afk');
      root.removeAttribute('data-afk-enough');
      playing = false;
      return;
    }
    if (isShorts(url)) {
      root.setAttribute('data-afk', 'checking');
      if (!acted) leave(blockPage);
      return;
    }

    const id = videoIdOf(url);
    const isMusic = id === null || known.get(id) === true;
    root.setAttribute('data-afk', isMusic ? 'on' : 'checking');

    const unknown = markItems();
    if (id && !known.has(id)) unknown.add(id);
    if (unknown.size > 0 && !asking && Date.now() >= retryAt)
      void ask([...unknown]);

    if (!id) return;
    if (isMusic) whileMusicPlays(id);
    else if (known.get(id) === false) reject(id, blockPage);
    else if (failures >= 2 && !acted) leave(blockPage);
  }

  function stop() {
    style.remove();
    root.removeAttribute('data-afk');
    root.removeAttribute('data-afk-enough');
  }

  return { update, stop };
}
