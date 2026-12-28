import { expect, it, vi } from 'vitest';

const made = vi.hoisted(() => vi.fn());
vi.mock('zod', async (importOriginal) => {
  const { z, ...rest } = await importOriginal<typeof import('zod')>();
  const toJSONSchema = (...args: [never]) => {
    made();
    return z.toJSONSchema(...args);
  };
  return { ...rest, z: { ...z, toJSONSchema } };
});

it('describes the tools while starting up, not during a request', async () => {
  const { toolList } = await import('./tools');
  const before = made.mock.calls.length;
  expect(before).toBeGreaterThan(0);
  expect(toolList).toHaveLength(before);
  expect(made).toHaveBeenCalledTimes(before);
});
