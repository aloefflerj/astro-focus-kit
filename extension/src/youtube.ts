/** In chrome.storage.local: whether the switch in the popup is on. */
export const ALLOW_MUSIC_KEY = 'allowMusic';

/** The optional permission that the switch asks for. */
export const YOUTUBE_ORIGIN = 'https://www.youtube.com/*';

/** Sent to the worker by the script on YouTube's pages. */
export interface MusicRequest {
  type: 'find-music';
  ids: string[];
}
/** The ones that are music, or null when they could not be checked. */
export type MusicResponse = string[] | null;

// URL.parse needs Chrome 126
function parse(url: string): URL | null {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

const hostOf = (url: string) => parse(url)?.hostname;

export const isYouTube = (url: string) => hostOf(url) === 'www.youtube.com';
export const isYouTubeMusic = (url: string) =>
  hostOf(url) === 'music.youtube.com';

export const isShorts = (url: string) =>
  parse(url)?.pathname.startsWith('/shorts/') ?? false;

/** The video that a YouTube address plays, or null. */
export function videoIdOf(url: string): string | null {
  const parsed = parse(url);
  if (!parsed) return null;
  const id =
    parsed.pathname === '/watch'
      ? parsed.searchParams.get('v')
      : /^\/live\/([^/]+)/.exec(parsed.pathname)?.[1];
  return id && /^[\w-]{11}$/.test(id) ? id : null;
}
