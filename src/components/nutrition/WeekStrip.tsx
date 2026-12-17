import React from 'react';
import { useFoodWeek } from '../../hooks/useFood';
import { formatDay, fromLocalISO } from '../../lib/dates';
import type { FoodSummary } from '../../types/nutrition';
import { cardClass, Icon, LoadError, Loading } from '../ui';

const STATUS: Record<FoodSummary['days'][number]['status'], { label: string; icon: string }> = {
  not_logged: { label: 'Not logged', icon: 'remove' },
  no_target: { label: 'No plan yet', icon: 'horizontal_rule' },
  under: { label: 'Under target', icon: 'south' },
  on_target: { label: 'On target', icon: 'check' },
  over: { label: 'Over target', icon: 'north' },
};
const PLOT_HEIGHT = 72; // px

interface WeekStripProps {
  day: string;
  today: string;
  onSelect: (day: string) => void;
}

/** Calories of 7 days against the target that was active on each of them. */
export const WeekStrip: React.FC<WeekStripProps> = ({ day, today, onSelect }) => {
  const { data, isPending, error, refetch } = useFoodWeek(day);
  const title = day === today ? 'Last 7 days' : `7 days to ${formatDay(day)}`;
  const top = Math.max(1, ...(data?.days.flatMap(({ calories, target }) => [calories, target?.calories ?? 0]) ?? []));
  const height = (calories: number) => Math.round((calories / top) * PLOT_HEIGHT);
  return (
    <section className={`${cardClass} p-4 space-y-3`}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-headline text-base font-bold">{title}</h2>
        {data && (
          <p className="text-xs text-outline text-right">
            {data.adherence_percent === null ? (
              'No days to compare yet'
            ) : (
              <><strong className="font-headline text-base text-on-surface">{`${data.adherence_percent}%`}</strong> on target</>
            )}
          </p>
        )}
      </div>
      {isPending ? (
        <Loading label="Loading your week…" />
      ) : !data ? (
        <LoadError what="your week" error={error} onRetry={refetch} />
      ) : (
        <>
          <div className="grid grid-cols-7 gap-1">
            {data.days.map(({ date, calories, target, status, entries }) => {
              const { label, icon } = STATUS[status];
              const eaten = Math.round(calories).toLocaleString();
              const summary = [
                formatDay(date), entries ? `${eaten} kcal` : null, target && `target ${target.calories.toLocaleString()} kcal`, label,
              ].filter(Boolean).join(', ');
              return (
                <button key={date} type="button" title={summary} aria-label={summary} onClick={() => onSelect(date)}
                  className="flex flex-col items-center gap-1 py-1 rounded-lg hover:bg-surface-container cursor-pointer min-w-0">
                  <span className="font-headline text-[10px] tabular-nums text-on-surface-variant">{entries ? eaten : '–'}</span>
                  <span className="relative w-full" style={{ height: PLOT_HEIGHT }}>
                    <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-5 rounded-t bg-primary-container" style={{ height: height(calories) }} />
                    {target && (
                      <span className="absolute inset-x-1 h-0.5 bg-on-surface" style={{ bottom: height(target.calories) - 1 }} />
                    )}
                  </span>
                  <span className="w-full border-t border-surface-container-highest pt-1 font-headline text-[10px] uppercase text-outline">
                    {fromLocalISO(date).toLocaleDateString(undefined, { weekday: 'short' })}
                  </span>
                  <Icon name={icon} className="text-[14px] text-on-surface-variant" />
                </button>
              );
            })}
          </div>
          <p className="text-xs text-outline">
            The white line is the target of that day. On target means within 10%. Days without entries are not counted.
          </p>
        </>
      )}
    </section>
  );
};
