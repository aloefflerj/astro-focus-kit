import { describe, expect, it } from 'vitest';
import { DEFAULT_SITES } from '../defaults';
import { effectiveSites, matchSite, normalizeSite } from '../sites';

describe('normalizeSite', () => {
  it.each([
    [' HTTPS://www.YouTube.com/ ', 'youtube.com'],
    ['reddit.com/r/all/', 'reddit.com/r/all'],
    ['http://news.site.com/a?b=c#d', 'news.site.com/a'],
  ])('turns %j into %j', (input, expected) => {
    expect(normalizeSite(input)).toBe(expected);
  });

  it.each(['', '   ', 'youtube', 'not a site', 'https://', '.com'])(
    'rejects %j',
    (input) => {
      expect(normalizeSite(input)).toBeNull();
    }
  );
});

describe('matchSite', () => {
  const sites = { yt: 'youtube.com', ra: 'reddit.com/r/all' };

  it.each([
    ['https://youtube.com', 'yt'],
    ['https://m.youtube.com/watch?v=1', 'yt'],
    ['https://WWW.YOUTUBE.COM/', 'yt'],
    ['https://google.com/search?q=youtube.com', null],
    ['https://notyoutube.com', null],
    ['https://reddit.com/r/all', 'ra'],
    ['https://reddit.com/r/all/top', 'ra'],
    ['https://reddit.com/r/allthings', null],
    ['https://reddit.com/', null],
    ['chrome://extensions', null],
    ['not a url', null],
  ])('%s -> %s', (url, expected) => {
    expect(matchSite(url, sites)).toBe(expected);
  });

  it('ignores a stored entry that is not a valid site', () => {
    expect(matchSite('https://example.com', { bad: '' })).toBeNull();
  });
});

describe('effectiveSites', () => {
  it('falls back to the defaults when the list is empty', () => {
    expect(effectiveSites({})).toEqual(DEFAULT_SITES);
  });

  it('keeps a list that has entries', () => {
    expect(effectiveSites({ a: 'a.com' })).toEqual({ a: 'a.com' });
  });
});

it('has the 13 agreed default sites', () => {
  expect(Object.values(DEFAULT_SITES)).toEqual([
    'youtube.com',
    'instagram.com',
    'facebook.com',
    'twitter.com',
    'x.com',
    'linkedin.com',
    'netflix.com',
    'reddit.com',
    'twitch.com',
    'twitch.tv',
    'pinterest.com',
    'g1.com',
    'globo.com',
  ]);
  expect(DEFAULT_SITES.youtube).toBe('youtube.com');
});
