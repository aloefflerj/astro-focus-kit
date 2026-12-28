import { expect, it } from 'vitest';
import { eventsOn, type CalendarEvent } from '../calendar';

const event = (
  title: string,
  start: number | string,
  end: number | string
): CalendarEvent => ({
  id: title,
  series: title,
  repeats: false,
  title,
  color: '',
  link: '',
  start,
  end,
});
const at = (text: string) => +new Date(`${text}Z`);
const dayOf = (instant: number) => new Date(instant).toISOString().slice(0, 10);
const on = (day: string, ...events: CalendarEvent[]) =>
  eventsOn(events, day, dayOf).map(({ title }) => title);

it('puts whole days first, and the rest by time', () => {
  expect(
    on(
      '2027-01-04',
      event('late', at('2027-01-04T18:00'), at('2027-01-04T19:00')),
      event('early', at('2027-01-04T09:00'), at('2027-01-04T10:00')),
      event('birthday', '2027-01-04', '2027-01-05'),
      event('tomorrow', '2027-01-05', '2027-01-06')
    )
  ).toEqual(['birthday', 'early', 'late']);
});

it('shows longer ones on each of their days, and not after they end', () => {
  const trip = event('trip', '2027-01-04', '2027-01-06');
  const party = event('party', at('2027-01-04T22:00'), at('2027-01-06T00:00'));
  expect(on('2027-01-03', trip, party)).toEqual([]);
  expect(on('2027-01-04', trip, party)).toEqual(['trip', 'party']);
  expect(on('2027-01-05', trip, party)).toEqual(['trip', 'party']);
  expect(on('2027-01-06', trip, party)).toEqual([]);
});

it('shows one that takes no time', () => {
  const instant = at('2027-01-04T00:00');
  expect(on('2027-01-04', event('now', instant, instant))).toEqual(['now']);
});
