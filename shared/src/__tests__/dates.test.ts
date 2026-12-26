import { expect, it } from 'vitest';
import { toDayKey } from '../dates';

it('uses the local calendar day, not the UTC one', () => {
  expect(toDayKey(new Date('2026-12-26T01:30:00Z'))).toBe('2026-12-25');
});

it('pads single-digit months and days', () => {
  expect(toDayKey(new Date(2026, 0, 5, 12))).toBe('2026-01-05');
});
