import { expect, it } from 'vitest';
import { isRealDay, isTimeZone, simplify, todayIn } from './names';

it('finds a name however it is written', () => {
  expect(simplify('  Lista de  Compras ')).toBe('lista de compras');
  expect(simplify('Pão')).toBe(simplify('pao'));
});

it('knows the day where the user is', () => {
  const now = new Date('2027-01-01T02:00:00Z');
  expect(todayIn('America/Sao_Paulo', now)).toBe('2026-12-31');
  expect(todayIn('Europe/Lisbon', now)).toBe('2027-01-01');
});

it('checks days and time zones', () => {
  expect(['2028-02-29', '2027-02-29', '2027-1-1', 'x'].map(isRealDay)).toEqual([
    true,
    false,
    false,
    false,
  ]);
  expect(['America/Sao_Paulo', 'Mars/One', ''].map(isTimeZone)).toEqual([
    true,
    false,
    false,
  ]);
});
