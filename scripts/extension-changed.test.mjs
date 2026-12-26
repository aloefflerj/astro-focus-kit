import { expect, it, vi } from 'vitest';
import { extensionChanged } from './extension-changed.mjs';

const deployments = [
  { id: 3, sha: 'ccc' },
  { id: 2, sha: 'bbb' },
  { id: 1, sha: 'aaa' },
];
const states = { 3: ['failure'], 2: ['inactive', 'success'], 1: ['success'] };

const check = (differs, list = deployments) => {
  const changedSince = vi.fn(async () => differs);
  const result = extensionChanged({
    listDeployments: async () => list,
    listStates: async (id) => states[id],
    changedSince,
  });
  return { result, changedSince };
};

it('compares with the last version that was submitted, not with failed attempts', async () => {
  const { result, changedSince } = check(true);
  expect(await result).toBe(true);
  expect(changedSince.mock.calls).toEqual([['bbb']]);
});

it('has nothing to publish when nothing changed since then', async () => {
  expect(await check(false).result).toBe(false);
});

it('publishes when nothing was ever submitted', async () => {
  expect(await check(false, []).result).toBe(true);
  expect(await check(false, [{ id: 3, sha: 'ccc' }]).result).toBe(true);
});
