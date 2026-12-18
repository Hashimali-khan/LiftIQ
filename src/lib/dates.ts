/**
 * The user's LOCAL calendar date as YYYY-MM-DD. Use it for every day-based column
 * (eaten_on, measured_on, drank_on). toISOString() gives the UTC date, which is
 * still yesterday in Pakistan before 5 a.m.
 */
export function localDateISO(d: Date = new Date()): string {
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${month}-${day}`;
}

/** '2026-12-18' -> local midnight. new Date('2026-12-18') is UTC midnight, the day before in America. */
export function fromLocalISO(iso: string): Date {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day);
}

/** True for a date that exists, written as YYYY-MM-DD. */
export function isLocalISO(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && localDateISO(fromLocalISO(value)) === value;
}

export function addDaysISO(iso: string, days: number): string {
  const date = fromLocalISO(iso);
  date.setDate(date.getDate() + days);
  return localDateISO(date);
}

/** The local date `years` years before `from`, as YYYY-MM-DD. */
export function yearsAgoISO(years: number, from: Date = new Date()): string {
  return localDateISO(new Date(from.getFullYear() - years, from.getMonth(), from.getDate()));
}

/** '2026-12-18T…' or '2026-12-18' -> 'Fri, 18 Dec' in the user's language. The year is added when it is not this year. */
export function formatDay(iso: string): string {
  const date = isLocalISO(iso) ? fromLocalISO(iso) : new Date(iso);
  return date.toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric',
  });
}

/** '2026-12-18' -> '18 Dec' in the user's language. */
export function formatShortDay(iso: string): string {
  return fromLocalISO(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

/** The name the server needs to find the user's local days, e.g. 'Asia/Karachi'. */
export const timeZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

/** 65 -> '1 h 5 min' */
export function formatMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours} h ${minutes % 60} min` : `${minutes} min`;
}

/** Seconds -> '04:05' or '01:04:05' */
export function formatClock(totalSeconds: number): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  const hours = Math.floor(totalSeconds / 3600);
  const rest = `${pad(Math.floor((totalSeconds % 3600) / 60))}:${pad(totalSeconds % 60)}`;
  return hours ? `${pad(hours)}:${rest}` : rest;
}
