/** The same for "Lista de Compras" and "lista de compras ". */
export const simplify = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

// The first use loads the time zones, which takes most of the 10 ms that a
// request may use on Cloudflare's free plan. Starting up has its own limit.
new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/Sao_Paulo',
  dateStyle: 'short',
}).format(0);

/** The day it is now in a time zone, as YYYY-MM-DD. */
export const todayIn = (timeZone: string, now: Date): string =>
  new Intl.DateTimeFormat('sv-SE', { timeZone, dateStyle: 'short' }).format(
    now
  );

export function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return value !== '';
  } catch {
    return false;
  }
}

/** Whether a day is written as YYYY-MM-DD and exists. */
export function isRealDay(day: string): boolean {
  const date = new Date(`${day}T00:00:00Z`);
  return !isNaN(+date) && date.toISOString().slice(0, 10) === day;
}
