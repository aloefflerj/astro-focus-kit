import { expect, it } from 'vitest';
import { parseNews, plain } from './newsReader';

const AT = Date.UTC(2026, 11, 28, 12);

it('reads RSS', () => {
  const text = `<?xml version="1.0"?><rss><channel><title>A blog</title><link>https://a.example</link>
    <item><title><![CDATA[Q&A: a <b>new</b> model]]></title>
      <link>https://a.example/new?a=1&amp;b=2</link>
      <description><![CDATA[<item>no</item>]]></description>
      <pubDate>Mon, 28 Dec 2026 12:00:00 GMT</pubDate></item>
    <item><title>Tom &amp;amp; Ana&#8217;s caf&#xE9;</title><link><![CDATA[https://a.example/2]]></link>
      <pubDate>Mon, 28 Dec 2026 17:30:00 +0530</pubDate></item>
  </channel></rss>`;
  expect(parseNews('feed', text)).toEqual([
    { title: 'Q&A: a new model', url: 'https://a.example/new?a=1&b=2', at: AT },
    { title: 'Tom & Ana’s café', url: 'https://a.example/2', at: AT },
  ]);
});

it('reads Atom', () => {
  const text = `<feed><title>B</title><entry><title type="html">A &lt;em&gt;small&lt;/em&gt; thing</title>
    <link rel="self" href="https://b.example/feed"/><link href="https://b.example/1" rel="alternate"/>
    <published>2026-12-28T12:00:00Z</published><updated>2026-12-29T12:00:00Z</updated></entry></feed>`;
  expect(parseNews('feed', text)).toEqual([
    { title: 'A small thing', url: 'https://b.example/1', at: AT },
  ]);
});

it('leaves out what is cut, has no date or has another kind of link', () => {
  const item = (title: string, link: string, date = '2026-12-28T12:00:00Z') =>
    `<item><title>${title}</title><link>${link}</link><pubDate>${date}</pubDate></item>`;
  const text =
    item('Script', 'javascript:alert(1)') +
    item('Not safe', 'http://a.example') +
    item('No date', 'https://a.example', 'soon') +
    item('', 'https://a.example') +
    item('Good', 'https://a.example/good') +
    '<item><title>Cut he';
  expect(parseNews('feed', text).map(({ title }) => title)).toEqual(['Good']);
  expect(parseNews('feed', '<html>Not found</html>')).toEqual([]);
});

it('reads the front page of Hacker News', () => {
  const hits = [
    {
      title: 'A post',
      url: 'https://c.example',
      created_at: '2026-12-28T12:00:00Z',
      objectID: '1',
    },
    {
      title: 'Ask HN: why?',
      created_at: '2026-12-28T12:00:00Z',
      objectID: '2',
    },
    {
      title: 'The <dialog> tag',
      url: 'http://d.example',
      created_at: '2026-12-28T12:00:00Z',
      objectID: '3',
    },
  ];
  expect(parseNews('hackerNews', JSON.stringify({ hits }))).toEqual([
    { title: 'A post', url: 'https://c.example/', at: AT },
    {
      title: 'Ask HN: why?',
      url: 'https://news.ycombinator.com/item?id=2',
      at: AT,
    },
    {
      title: 'The <dialog> tag',
      url: 'https://news.ycombinator.com/item?id=3',
      at: AT,
    },
  ]);
});

it('reads what someone wrote on Bluesky, not what they shared or answered', () => {
  const post = (text: string, more = {}) => ({
    post: {
      uri: `at://did:plc:x/app.bsky.feed.post/${text[0]}`,
      author: { handle: 'ana.example' },
      record: { text, createdAt: '2026-12-28T12:00:00Z', ...more },
    },
  });
  const feed = [
    post('Tests are\n\ngood, and they are cheaper than a night of fixing'),
    post('Okay then'),
    { ...post('Shared'), reason: { $type: 'app.bsky.feed.defs#reasonRepost' } },
    post('Reply', { reply: {} }),
    post(' '),
  ];
  expect(parseNews('bluesky', JSON.stringify({ feed }))).toEqual([
    {
      title: 'Tests are good, and they are cheaper than a night of fixing',
      url: 'https://bsky.app/profile/ana.example/post/T',
      at: AT,
    },
  ]);
});

it('makes titles plain and short', () => {
  expect(plain('a\u0000b\u202Ec\t d', 160)).toBe('a b c d');
  expect(plain('1 < 2 and 3 > 2', 160)).toBe('1 < 2 and 3 > 2');
  expect(plain('&#99999999; &unknown;', 160)).toBe('&unknown;');
  const long = plain('word '.repeat(100), 160);
  expect(long.length).toBeLessThanOrEqual(160);
  expect(long).toMatch(/word…$/);
});

it('reads only the first items of a feed, which are the newest', () => {
  const item =
    '<item><title>One</title><link>https://a.example</link><pubDate>2026-12-28T12:00:00Z</pubDate></item>';
  expect(parseNews('feed', item.repeat(50))).toHaveLength(10);
});
