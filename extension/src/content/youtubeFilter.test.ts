// @vitest-environment-options {"url": "https://www.youtube.com/"}
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createYouTubeFilter } from './youtubeFilter';

const BLOCK = 'https://astro.example/block/yt';
const song = (n: number) => `song${n}`.padEnd(11, '_');
const talk = (n: number) => `talk${n}`.padEnd(11, '_');

let blocked: boolean;
let online: boolean;
const findMusic = vi.fn(async (ids: string[]) =>
  online ? ids.filter((id) => id.startsWith('song')) : null
);
const leave = vi.fn();
let filter: ReturnType<typeof createYouTubeFilter>;

const visit = (url: string) => history.pushState(null, '', url);
const card = (href: string, tag = 'yt-lockup-view-model', extra = '') =>
  `<${tag} ${extra}><a href="${href}">x</a></${tag}>`;
const watch = (id: string) => card(`/watch?v=${id}`);
const row = (id: string, extra = '') =>
  card(`/watch?v=${id}&list=PL1`, 'ytd-playlist-panel-video-renderer', extra);
const related = (...ids: string[]) =>
  `<ytd-watch-next-secondary-results-renderer>${ids.map(watch).join('')}</ytd-watch-next-secondary-results-renderer>`;
const shown = () =>
  [...document.querySelectorAll('[data-afk-music] a')].map((a) =>
    a.getAttribute('href')
  );
const mode = () => document.documentElement.getAttribute('data-afk');

/** Long enough for the answer, and for what follows from it. */
async function look() {
  filter.update();
  await vi.advanceTimersByTimeAsync(0);
  filter.update();
}

beforeEach(() => {
  vi.useFakeTimers();
  blocked = true;
  online = true;
  findMusic.mockClear();
  leave.mockReset();
  sessionStorage.clear();
  document.body.innerHTML = '';
  visit('/');
  filter = createYouTubeFilter({
    blockPageFor: () => (blocked ? BLOCK : null),
    findMusic,
    leave,
  });
});
afterEach(() => {
  filter.stop();
  vi.useRealTimers();
});

it('shows only music, and nothing before it knows', async () => {
  document.body.innerHTML =
    watch(song(1)) +
    watch(talk(1)) +
    card(`/watch?v=${song(2)}&list=PL1`) +
    card('/playlist?list=PL2') +
    card('/shorts/abc');
  filter.update();
  expect(shown()).toEqual(['/playlist?list=PL2']);
  await look();
  expect(shown()).toEqual([
    `/watch?v=${song(1)}`,
    `/watch?v=${song(2)}&list=PL1`,
    '/playlist?list=PL2',
  ]);
  expect(findMusic).toHaveBeenCalledTimes(1);
  expect(leave).not.toHaveBeenCalled();
});

it('looks again when YouTube puts another video in the same card', async () => {
  document.body.innerHTML = watch(song(1));
  await look();
  document.querySelector('a')!.setAttribute('href', `/watch?v=${talk(1)}`);
  await look();
  expect(shown()).toEqual([]);
});

it('does nothing while YouTube is not blocked', async () => {
  blocked = false;
  visit(`/watch?v=${talk(1)}`);
  document.body.innerHTML = watch(talk(2));
  await look();
  expect([mode(), findMusic.mock.calls, leave.mock.calls]).toEqual([
    null,
    [],
    [],
  ]);
});

it('starts and stops with the blocking', async () => {
  await look();
  expect(mode()).toBe('on');
  blocked = false;
  filter.update();
  expect(mode()).toBeNull();
});

it('stops loading more after hiding many', async () => {
  const many = Array.from({ length: 200 }, (_, n) => watch(talk(n)));
  document.body.innerHTML = many.join('');
  await look();
  const enough = () => document.documentElement.hasAttribute('data-afk-enough');
  expect(enough()).toBe(true);
  document.body.innerHTML = '';
  visit('/results?search_query=queen');
  await look();
  expect(enough()).toBe(false);
});

it('plays music', async () => {
  visit(`/watch?v=${song(1)}`);
  filter.update();
  expect(mode()).toBe('checking');
  await look();
  expect(mode()).toBe('on');
  expect(leave).not.toHaveBeenCalled();
});

it('blocks another video opened directly, once', async () => {
  visit(`/watch?v=${talk(1)}`);
  await look();
  await look();
  expect(leave.mock.calls).toEqual([[BLOCK]]);
  expect(mode()).toBe('checking');
});

it('blocks Shorts without asking', async () => {
  visit(`/shorts/${song(1)}`);
  await look();
  expect(leave.mock.calls).toEqual([[BLOCK]]);
  expect(findMusic).not.toHaveBeenCalled();
});

it('blocks a video that cannot be checked, after trying again', async () => {
  online = false;
  visit(`/watch?v=${song(1)}`);
  await look();
  expect(leave).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(3_000);
  await look();
  expect(leave.mock.calls).toEqual([[BLOCK]]);
});

it('plays suggested music when another video comes next', async () => {
  visit(`/watch?v=${song(1)}`);
  document.body.innerHTML = related(talk(2), song(2), song(3));
  await look();
  visit(`/watch?v=${talk(1)}`);
  await look();
  expect(leave.mock.calls).toEqual([[`/watch?v=${song(2)}`]]);
});

it('does not suggest what was just played', async () => {
  visit(`/watch?v=${song(2)}`);
  await look();
  visit(`/watch?v=${song(1)}`);
  document.body.innerHTML = related(song(2), song(3));
  await look();
  visit(`/watch?v=${talk(1)}`);
  await look();
  expect(leave.mock.calls).toEqual([[`/watch?v=${song(3)}`]]);
});

it('goes home when there is no music to suggest', async () => {
  visit(`/watch?v=${song(1)}`);
  await look();
  visit(`/watch?v=${talk(1)}`);
  await look();
  expect(leave.mock.calls).toEqual([['/']]);
});

describe('in a playlist', () => {
  const clicked = vi.fn((event: Event) => {
    event.preventDefault();
    return (event.target as Element).getAttribute('href');
  });
  beforeEach(() => {
    clicked.mockClear();
    document.body.addEventListener('click', clicked);
  });
  afterEach(() => document.body.removeEventListener('click', clicked));

  it('skips to the next music video', async () => {
    visit(`/watch?v=${talk(1)}&list=PL1`);
    document.body.innerHTML =
      row(song(1)) +
      row(talk(1), 'selected') +
      row(talk(2)) +
      row(song(2)) +
      row(song(3));
    await look();
    await look();
    expect(clicked.mock.results.map(({ value }) => value as string)).toEqual([
      `/watch?v=${song(2)}&list=PL1`,
    ]);
    expect(leave).not.toHaveBeenCalled();
  });

  it('waits until YouTube shows the playlist', async () => {
    visit(`/watch?v=${talk(1)}&list=PL1`);
    await look();
    expect(leave).not.toHaveBeenCalled();
    document.body.innerHTML = row(talk(1)) + row(song(1));
    await look();
    expect(clicked).toHaveBeenCalledTimes(1);
  });

  it('blocks when no playlist is shown', async () => {
    visit(`/watch?v=${talk(1)}&list=PL1`);
    await look();
    await vi.advanceTimersByTimeAsync(8_000);
    await look();
    expect(leave.mock.calls).toEqual([[BLOCK]]);
  });

  it('goes home when no music follows, or blocks if none was played', async () => {
    document.body.innerHTML = row(song(1)) + row(talk(1)) + row(talk(2));
    visit(`/watch?v=${talk(1)}&list=PL1`);
    await look();
    visit(`/watch?v=${song(1)}&list=PL1`);
    await look();
    visit(`/watch?v=${talk(1)}&list=PL1`);
    await look();
    expect(leave.mock.calls).toEqual([[BLOCK], ['/']]);
  });

  it('blocks when the click does nothing', async () => {
    visit(`/watch?v=${talk(1)}&list=PL1`);
    document.body.innerHTML = row(talk(1)) + row(song(1));
    await look();
    await vi.advanceTimersByTimeAsync(16_000);
    await look();
    expect(leave.mock.calls).toEqual([[BLOCK]]);
  });
});
