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

/** The local date `years` years before `from`, as YYYY-MM-DD. */
export function yearsAgoISO(years: number, from: Date = new Date()): string {
  return localDateISO(new Date(from.getFullYear() - years, from.getMonth(), from.getDate()));
}

/** '2026-12-18T…' -> 'Fri, 18 Dec' in the user's language. The year is added when it is not this year. */
export function formatDay(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric',
  });
}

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
