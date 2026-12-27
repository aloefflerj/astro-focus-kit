import { expect, it } from 'vitest';
import { isShorts, isYouTube, isYouTubeMusic, videoIdOf } from './youtube';

const YT = 'https://www.youtube.com';

it.each([
  [`${YT}/watch?v=dQw4w9WgXcQ`, 'dQw4w9WgXcQ'],
  [`${YT}/watch?list=PL1&v=dQw4w9WgXcQ&t=3s`, 'dQw4w9WgXcQ'],
  [`${YT}/live/dQw4w9WgXcQ?si=x`, 'dQw4w9WgXcQ'],
  [`${YT}/watch?v=short`, null],
  [`${YT}/watch`, null],
  [`${YT}/results?search_query=v`, null],
  ['not an address', null],
])('finds the video of %s', (url, id) => {
  expect(videoIdOf(url)).toBe(id);
});

it('tells the parts of YouTube apart', () => {
  expect(isYouTube(`${YT}/`)).toBe(true);
  expect(isYouTube('https://music.youtube.com/')).toBe(false);
  expect(isYouTubeMusic('https://music.youtube.com/')).toBe(true);
  expect(isYouTube('https://www.youtube.com.example.com/')).toBe(false);
  expect(isShorts(`${YT}/shorts/dQw4w9WgXcQ`)).toBe(true);
  expect(isShorts(`${YT}/watch?v=dQw4w9WgXcQ`)).toBe(false);
});
