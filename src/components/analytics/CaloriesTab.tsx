import React from 'react';
import { Link } from 'react-router-dom';
import { useFoodRange } from '../../hooks/useFood';
import { addDaysISO, formatDay, formatShortDay, localDateISO } from '../../lib/dates';
import { ChartCard, LegendItem } from '../charts/ChartCard';
import { ColumnChart } from '../charts/ColumnChart';
import { StatTile } from '../charts/StatTile';
import { Empty, LoadError, Loading } from '../ui';
import type { RangeOf } from './ranges';

const DAYS: Record<RangeOf<'calories'>, number> = { '1w': 7, '1m': 30, '3m': 90 };
const STATUS = { not_logged: 'Not logged', no_target: 'No plan yet', under: 'Under', on_target: 'On target', over: 'Over' } as const;
const kcal = (value: number) => `${Math.round(value).toLocaleString()} kcal`;

export const CaloriesTab: React.FC<{ range: RangeOf<'calories'> }> = ({ range }) => {
  const today = localDateISO();
  const { data, isPending, error, refetch } = useFoodRange(addDaysISO(today, 1 - DAYS[range]), today);

  if (isPending) return <Loading label="Loading your calories…" />;
  if (!data) return <LoadError what="your calories" error={error} onRetry={refetch} />;
  const logged = data.days.filter((day) => day.entries > 0);
  if (logged.length === 0) {
    return <Empty>No food logged in this range. <Link to="/nutrition" className="text-primary font-bold hover:underline">Log a meal</Link></Empty>;
  }
  const average = logged.reduce((sum, day) => sum + day.calories, 0) / logged.length;
  const hasTarget = data.days.some((day) => day.target);

  return (
    <>
      <dl className="grid grid-cols-2 gap-2.5">
        <StatTile label="Average per logged day" icon="local_fire_department" value={kcal(average)}
          detail={`${logged.length} of ${data.days.length} days logged`} />
        <StatTile label="Adherence" icon="target" percent={data.adherence_percent}
          value={data.adherence_percent === null ? '–' : `${data.adherence_percent}%`}
          detail={hasTarget ? 'Logged days within 10% of the target' : <Link to="/nutrition/plan" className="text-primary font-bold hover:underline">Create a plan first</Link>} />
      </dl>
      <ChartCard title="Calories per day" note="In kcal. Days without entries have no bar and are not counted."
        table={{
          columns: ['Day', 'Calories', 'Target', 'Result'],
          rows: [...data.days].reverse().map((day) => [
            formatDay(day.date), day.entries ? kcal(day.calories) : '–', day.target ? kcal(day.target.calories) : '–', STATUS[day.status],
          ]),
        }}>
        <ColumnChart columns={data.days.map((day) => ({
          label: formatShortDay(day.date),
          title: `${formatDay(day.date)} · ${STATUS[day.status]}`,
          value: day.entries ? Math.round(day.calories) : null,
          target: day.target?.calories ?? null,
          rows: [
            ...(day.entries ? [{ label: 'eaten', value: kcal(day.calories) }] : []),
            ...(day.target ? [{ label: 'target', value: kcal(day.target.calories) }] : []),
          ],
        }))} />
        {hasTarget && (
          <div className="flex gap-4">
            <LegendItem mark="bar">Eaten</LegendItem>
            <LegendItem mark="dashed">{`Target${data.days.at(-1)?.target ? ` (now ${kcal(data.days.at(-1)!.target!.calories)})` : ''}`}</LegendItem>
          </div>
        )}
      </ChartCard>
    </>
  );
};
