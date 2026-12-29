import type { NewsItem } from '@afk/shared/news';
import type { Format } from './newsSources';

export type Found = Omit<NewsItem, 'source'>;

/** The newest come first, and only a few are shown. */
const FEED_ITEMS = 10;
const TITLE = 160;
const POST = 200;
/** Shorter posts, such as "Okay then", say nothing on their own. */
const SHORTEST_POST = 40;

const NAMED: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

const decode = (text: string): string =>
  text.replace(
    /&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi,
    (all, decimal?: string, hex?: string, name?: string) => {
      if (name) return NAMED[name.toLowerCase()] ?? all;
      const code = decimal ? Number(decimal) : parseInt(hex!, 16);
      return code <= 0x10ffff ? String.fromCodePoint(code) : '';
    }
  );

/** On one line, without characters that hide or reorder the others. */
function tidy(text: string, length: number): string {
  const line = text
    .replace(
      /[\p{Cc}\p{Zl}\p{Zp}\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu,
      ' '
    )
    .replace(/\s+/g, ' ')
    .trim();
  if (line.length <= length) return line;
  const cut = line.slice(0, length - 1);
  return `${cut.slice(0, cut.lastIndexOf(' ')).trim() || cut}…`;
}

/** Titles in feeds can be HTML, and are often encoded twice. */
export const plain = (html: string, length: number): string =>
  tidy(decode(decode(html).replace(/<\/?[a-z][^>]*>/gi, '')), length);

function safeLink(link: string | undefined): string | null {
  try {
    const url = new URL(link ?? '');
    return url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

function toFound(title: string, link: string | null, date: string): Found[] {
  const at = Date.parse(date);
  return title && link && !isNaN(at) ? [{ title, url: link, at }] : [];
}

const escape = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const inside = (tag: string) => {
  const pattern = new RegExp(`<${tag}(?:\\s[^>]*)?>([^<]*)</${tag}>`);
  return (block: string) => pattern.exec(block)?.[1];
};
const titleOf = inside('title');
const linkOf = inside('link');
const pubDateOf = inside('pubDate');
const publishedOf = inside('published');
const updatedOf = inside('updated');

/** In Atom it is an attribute, and there can be others, such as to an image. */
const atomLinkOf = (block: string) =>
  [...block.matchAll(/<link\s([^>]*)>/g)]
    .map(([, all]) => all)
    .filter((all) => !/rel=/.test(all) || /rel="alternate"/.test(all))
    .map((all) => /href="([^"]*)"/.exec(all)?.[1])[0];

/** RSS or Atom. With patterns, since the text can be cut anywhere. */
function readFeed(text: string): Found[] {
  // Otherwise what is quoted inside could look like the feed itself
  const quoted = text.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, inner) =>
    escape(inner)
  );
  const blocks: string[] = [];
  for (const [block] of quoted.matchAll(/<(item|entry)\b[\s\S]*?<\/\1>/g))
    if (blocks.push(block) === FEED_ITEMS) break;
  return blocks.flatMap((block) =>
    toFound(
      plain(titleOf(block) ?? '', TITLE),
      safeLink(decode(linkOf(block) || atomLinkOf(block) || '').trim()),
      pubDateOf(block) ?? publishedOf(block) ?? updatedOf(block) ?? ''
    )
  );
}

interface HackerNews {
  hits: {
    title?: string;
    url?: string;
    created_at: string;
    objectID: string;
  }[];
}
const readHackerNews = ({ hits }: HackerNews): Found[] =>
  hits.flatMap(({ title, url, created_at, objectID }) =>
    toFound(
      tidy(title ?? '', TITLE),
      safeLink(url) ?? `https://news.ycombinator.com/item?id=${objectID}`,
      created_at
    )
  );

interface Bluesky {
  feed: {
    post: {
      uri: string;
      author: { handle: string };
      record: { text?: string; createdAt: string; reply?: unknown };
    };
    /** Why it is there, when it is by someone else. */
    reason?: unknown;
  }[];
}
const readBluesky = ({ feed }: Bluesky): Found[] =>
  feed
    .filter(
      ({ post: { record }, reason }) =>
        !reason &&
        !record.reply &&
        (record.text ?? '').trim().length >= SHORTEST_POST
    )
    .flatMap(({ post: { uri, author, record } }) =>
      toFound(
        tidy(record.text ?? '', POST),
        safeLink(
          `https://bsky.app/profile/${author.handle}/post/${uri.split('/').pop()}`
        ),
        record.createdAt
      )
    );

export function parseNews(format: Format, text: string): Found[] {
  if (format === 'feed') return readFeed(text);
  const json = JSON.parse(text);
  return format === 'hackerNews' ? readHackerNews(json) : readBluesky(json);
}
