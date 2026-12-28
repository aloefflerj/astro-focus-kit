import { expect, it } from 'vitest';
import { daysBetween, instantOf, timeIn } from './times';

const iso = (day: string, time: string, zone: string) =>
  new Date(instantOf(day, time, zone)).toISOString();

it('knows when a time is, in each time zone', () => {
  expect(iso('2027-01-04', '08:00', 'America/Sao_Paulo')).toBe(
    '2027-01-04T11:00:00.000Z'
  );
  expect(iso('2027-01-04', '00:30', 'Asia/Tokyo')).toBe(
    '2027-01-03T15:30:00.000Z'
  );
  expect(timeIn('Asia/Tokyo', Date.parse('2027-01-03T15:30:00Z'))).toBe(
    '00:30'
  );
});

it('follows the clocks when they change', () => {
  // In New York they go forward at 02:00 on 14 March 2027
  expect(iso('2027-03-13', '08:00', 'America/New_York')).toContain('T13:00');
  expect(iso('2027-03-14', '08:00', 'America/New_York')).toContain('T12:00');
  expect(iso('2027-03-14', '01:30', 'America/New_York')).toContain('T06:30');
});

it('lists the local days between two instants', () => {
  const from = Date.parse('2027-01-04T02:00:00Z'); // still the 3rd
  expect(daysBetween(from, from + 24 * 3_600_000, 'America/Sao_Paulo')).toEqual(
    ['2027-01-03', '2027-01-04']
  );
});
