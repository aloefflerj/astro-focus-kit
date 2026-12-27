import { beforeEach, expect, it, vi } from 'vitest';
import { createMusicFinder } from './music';

const id = (n: number) => String(n).padStart(11, 'v');
let known: Record<string, boolean>;
let categories: Record<string, string>;
const fetchMock = vi.fn(async (input: string | URL | Request) => {
  const ids = new URL(String(input)).searchParams.get('id')!.split(',');
  const items = ids
    .filter((video) => categories[video])
    .map((video) => ({
      id: video,
      snippet: { categoryId: categories[video] },
    }));
  return Response.json({ items });
});
const create = () =>
  createMusicFinder({
    readKnown: async () => ({ ...known }),
    writeKnown: async (next) => void (known = next),
    fetch: fetchMock,
    apiKey: 'the key',
  });

beforeEach(() => {
  fetchMock.mockClear();
  known = {};
  categories = { [id(1)]: '10', [id(2)]: '24' };
});

it('finds the ones in the Music category, and remembers all of them', async () => {
  const ids = [id(1), id(2), id(3)];
  expect(await create()(ids)).toEqual([id(1)]);
  expect(known).toEqual({ [id(1)]: true, [id(2)]: false, [id(3)]: false });

  // Even after Chrome restarts the worker
  expect(await create()(ids)).toEqual([id(1)]);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  const { searchParams } = new URL(String(fetchMock.mock.calls[0][0]));
  expect(searchParams.get('key')).toBe('the key');
});

it('asks for 50 at a time', async () => {
  await create()(Array.from({ length: 120 }, (_, n) => id(n)));
  const sizes = fetchMock.mock.calls.map(
    ([url]) => new URL(String(url)).searchParams.get('id')!.split(',').length
  );
  expect(sizes).toEqual([50, 50, 20]);
});

it('does not ask twice for what two tabs want together', async () => {
  const find = create();
  await Promise.all([find([id(1)]), find([id(1), id(2)])]);
  const asked = fetchMock.mock.calls.map(([url]) =>
    new URL(String(url)).searchParams.get('id')
  );
  expect(asked).toEqual([id(1), id(2)]);
});

it('remembers nothing when YouTube refuses, and can try again', async () => {
  const find = create();
  fetchMock.mockResolvedValueOnce(new Response('', { status: 403 }));
  await expect(find([id(1)])).rejects.toThrow('403');
  expect(known).toEqual({});
  expect(await find([id(1)])).toEqual([id(1)]);
});
