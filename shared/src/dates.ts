/** The local calendar day as YYYY-MM-DD. */
export function toDayKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

// Days are counted in UTC, so that daylight saving time never makes one
// shorter or longer.
const DAY_MS = 86_400_000;

export function dayNumber(day: string): number {
  const [year, month, date] = day.split('-').map(Number);
  return Date.UTC(year, month - 1, date) / DAY_MS;
}

export const dayKeyOf = (number: number): string =>
  new Date(number * DAY_MS).toISOString().slice(0, 10);

/** As in Date.getDay(): 0 is Sunday. */
export const weekdayOf = (number: number): number =>
  new Date(number * DAY_MS).getUTCDay();
