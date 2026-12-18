import type { Period, Totals } from '../types/stats';
import { formatDay, formatShortDay, fromLocalISO } from './dates';
import { formatWeight, formatWeightChange, type WeightUnit } from './units';

const signed = (value: number, suffix = '') =>
  `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(Math.round(value)).toLocaleString()}${suffix}`;

/** 'December 2026', or '7 Dec – 13 Dec 2026'. */
export function periodTitle(period: Period, start: string, end: string): string {
  const last = fromLocalISO(end);
  return period === 'month'
    ? last.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
    : `${formatShortDay(start)} – ${last.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}`;
}

/** A day of a week ('Mon 7'), or a week of a month ('7–13', or '30' if only one day is left). */
export function partLabel(period: Period, { start, end }: Pick<Totals, 'start' | 'end'>): string {
  const first = fromLocalISO(start);
  if (period === 'week') return `${first.toLocaleDateString(undefined, { weekday: 'short' })} ${first.getDate()}`;
  if (start === end) return String(first.getDate());
  return `${first.getDate()}–${fromLocalISO(end).getDate()}`;
}

export const partTitle = ({ start, end }: Pick<Totals, 'start' | 'end'>) =>
  start === end ? formatDay(start) : `${formatShortDay(start)} – ${formatShortDay(end)}`;

export interface ReportStat {
  label: string;
  icon: string;
  value: string;
  /** The difference from the period before, or null if one of the two has no data. */
  delta: string | null;
  /** More about the period itself. */
  note?: string;
}

/** The stat tiles of a report. */
export function reportStats(now: Totals, before: Totals, volumeChangePercent: number | null, unit: WeightUnit): ReportStat[] {
  const compare = (a: number | null, b: number | null, show: (difference: number) => string) =>
    a === null || b === null ? null : show(a - b);
  const kcal = (value: number | null) => (value === null ? '–' : `${Math.round(value).toLocaleString()} kcal`);
  return [
    { label: 'Workouts', icon: 'fitness_center', value: String(now.sessions), delta: compare(now.sessions, before.sessions, signed) },
    { label: 'Working sets', icon: 'checklist', value: String(now.working_sets), delta: compare(now.working_sets, before.working_sets, signed) },
    {
      label: 'Total volume', icon: 'weight', value: formatWeight(now.volume_kg, unit, 0),
      delta: volumeChangePercent === null ? null : signed(volumeChangePercent, '%'),
    },
    { label: 'Personal records', icon: 'military_tech', value: String(now.prs), delta: compare(now.prs, before.prs, signed) },
    {
      label: 'Average calories', icon: 'local_fire_department', value: kcal(now.avg_calories),
      delta: compare(now.avg_calories, before.avg_calories, (value) => signed(value, ' kcal')),
      note: `${now.logged_food_days} ${now.logged_food_days === 1 ? 'day' : 'days'} logged`,
    },
    {
      label: 'Adherence', icon: 'target', value: now.adherence_percent === null ? '–' : `${now.adherence_percent}%`,
      delta: compare(now.adherence_percent, before.adherence_percent, (value) => signed(value, ' points')),
      note: 'Logged days within 10% of target',
    },
    {
      label: 'Average weight', icon: 'monitor_weight', value: now.weight_avg_kg === null ? '–' : formatWeight(now.weight_avg_kg, unit),
      delta: compare(now.weight_avg_kg, before.weight_avg_kg, (value) => formatWeightChange(value, unit)),
      note: now.weight_change_kg === null
        ? undefined
        : `${formatWeight(now.weight_start_kg!, unit)} to ${formatWeight(now.weight_end_kg!, unit)} (${formatWeightChange(now.weight_change_kg, unit)})`,
    },
    {
      label: 'Longest logging streak', icon: 'bolt', value: `${now.best_streak_days} ${now.best_streak_days === 1 ? 'day' : 'days'}`,
      delta: compare(now.best_streak_days, before.best_streak_days, signed),
    },
  ];
}
