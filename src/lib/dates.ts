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
