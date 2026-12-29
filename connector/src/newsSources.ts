import type { Column } from '@afk/shared/news';

export type Format = 'feed' | 'hackerNews' | 'bluesky';

export interface Source {
  name: string;
  column: Column;
  format: Format;
  url: string;
}

const feed = (column: Column, name: string, url: string): Source => ({
  name,
  column,
  format: 'feed',
  url,
});

const person = (name: string, handle: string): Source => ({
  name,
  column: 'people',
  format: 'bluesky',
  url: `https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=${handle}&filter=posts_no_replies&limit=6`,
});

/**
 * Public, free, and read without an account. Cloudflare's free plan allows 50
 * requests at a time, counting those that only lead to another address.
 */
export const SOURCES: Source[] = [
  feed('ai', 'OpenAI', 'https://openai.com/news/rss.xml'),
  feed('ai', 'Hugging Face', 'https://huggingface.co/blog/feed.xml'),
  feed('ai', 'Google AI', 'https://blog.google/technology/ai/rss/'),
  feed('ai', 'Simon Willison', 'https://simonwillison.net/atom/entries/'),
  {
    name: 'Hacker News',
    column: 'tech',
    format: 'hackerNews',
    url: 'https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=15&attributesToRetrieve=title,url,created_at&attributesToHighlight=',
  },
  feed('tech', 'InfoQ', 'https://feed.infoq.com/'),
  feed('tech', 'GitHub', 'https://github.blog/changelog/feed/'),
  feed(
    'security',
    'The Hacker News',
    'https://feeds.feedburner.com/TheHackersNews'
  ),
  feed(
    'security',
    'BleepingComputer',
    'https://www.bleepingcomputer.com/feed/'
  ),
  feed('security', 'Krebs on Security', 'https://krebsonsecurity.com/feed/'),
  feed(
    'security',
    'Schneier on Security',
    'https://www.schneier.com/feed/atom/'
  ),
  person('Martin Fowler', 'martinfowler.com'),
  person('Armin Ronacher', 'mitsuhiko.at'),
  person('Simon Willison', 'simonwillison.net'),
  person('Troy Hunt', 'troyhunt.com'),
  person('Ethan Mollick', 'emollick.bsky.social'),
  person('antirez', 'antirez.bsky.social'),
  person('Jason Gorman', 'jasongorman.bsky.social'),
];
