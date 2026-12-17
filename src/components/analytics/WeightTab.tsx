import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useProfile } from '../../hooks/useProfile';
import { useWeightTrend } from '../../hooks/useStats';
import { formatDay } from '../../lib/dates';
import { formatWeight, formatWeightChange, fromKg } from '../../lib/units';
import { weightFeedback } from '../../lib/weight';
import type { RangeKey } from '../../types/stats';
import { ChartCard, LegendItem } from '../charts/ChartCard';
import { StatTile } from '../charts/StatTile';
import { TimeChart } from '../charts/TimeChart';
import { Notice } from '../form';
import { cardClass, Icon, LoadError, Loading } from '../ui';
import { WeighInForm } from './WeighInForm';
import { WeightHistory } from './WeightHistory';

export const WeightTab: React.FC<{ range: RangeKey }> = ({ range }) => {
  const { profile, unit } = useProfile();
  const { data: trend, isPending, isPlaceholderData, error, refetch } = useWeightTrend(range);
  const [message, setMessage] = useState<string | null>(null);

  const goalKg = trend?.goal_weight_kg ?? null;
  const progress = trend?.goal_progress_percent ?? null;

  return (
    <>
      {isPending ? (
        <Loading label="Loading your weight…" />
      ) : !trend ? (
        <LoadError what="your weight trend" error={error} onRetry={refetch} />
      ) : (
        <>
          <dl className={`grid grid-cols-2 sm:grid-cols-3 gap-2.5 transition-opacity ${isPlaceholderData ? 'opacity-60' : ''}`}>
            <StatTile label="Current weight" icon="monitor_weight"
              value={trend.latest ? formatWeight(trend.latest.weight_kg, unit) : '–'}
              detail={trend.latest ? formatDay(trend.latest.measured_on) : 'No weigh-ins yet'} />
            <StatTile label="Change in this range" icon="trending_up"
              value={trend.change_kg === null ? '–' : formatWeightChange(trend.change_kg, unit)}
              detail={trend.change_kg === null ? 'Needs 2 weigh-ins' : `Over ${trend.points.length} weigh-ins`} />
            <div className="col-span-2 sm:col-span-1 grid">
              <StatTile label="Goal progress" icon="flag" percent={progress}
                value={progress === null ? '–' : `${Math.round(progress)}%`}
                detail={goalKg === null
                  ? <Link to="/settings" className="text-primary font-bold hover:underline">Set a goal weight</Link>
                  : trend.first
                    ? `${formatWeight(trend.first.weight_kg, unit)} to ${formatWeight(goalKg, unit)}`
                    : `Goal: ${formatWeight(goalKg, unit)}`} />
            </div>
          </dl>

          <ChartCard title="Body weight" stale={isPlaceholderData}
            note={`In ${unit}. The average covers the 7 days up to each weigh-in.`}
            table={{
              columns: ['Date', 'Weight', '7-day average'],
              rows: [...trend.points].reverse().map((point) => [
                formatDay(point.date), formatWeight(point.weight_kg, unit), formatWeight(point.ma7_kg, unit, 2),
              ]),
            }}>
            {trend.points.length < 2 ? (
              <p className="py-10 text-center text-sm text-outline">
                {trend.points.length === 0 ? 'No weigh-ins in this range.' : 'Only one weigh-in in this range.'}
                {' Your trend appears once there are two.'}
              </p>
            ) : (
              <>
                <TimeChart
                  points={trend.points.map((point) => ({
                    id: point.date,
                    date: point.date,
                    dot: fromKg(point.weight_kg, unit, 2),
                    line: fromKg(point.ma7_kg, unit, 2),
                    title: formatDay(point.date),
                    rows: [
                      { label: 'weigh-in', value: formatWeight(point.weight_kg, unit) },
                      { label: '7-day average', value: formatWeight(point.ma7_kg, unit, 2) },
                      ...(goalKg === null ? [] : [{ label: 'goal', value: formatWeight(goalKg, unit) }]),
                    ],
                  }))}
                  goal={goalKg === null ? undefined : { value: fromKg(goalKg, unit), label: `Goal ${formatWeight(goalKg, unit)}` }}
                />
                <div className="flex flex-wrap gap-x-4 gap-y-1">
                  <LegendItem mark="dot">Weigh-in</LegendItem>
                  <LegendItem mark="line">7-day average</LegendItem>
                  {goalKg !== null && <LegendItem mark="dashed">Goal</LegendItem>}
                </div>
              </>
            )}
          </ChartCard>

          <section className={`${cardClass} p-4 flex items-start gap-3`}>
            <Icon name="insights" className="text-[22px] text-secondary" />
            <div>
              <h2 className="font-headline text-sm font-bold">Coach feedback</h2>
              <p className="text-sm text-on-surface-variant mt-1">
                {weightFeedback(trend, profile?.goal ?? null, profile?.pace_kg_per_week ?? null, unit)}
              </p>
            </div>
          </section>
        </>
      )}

      {message && <Notice kind="success">{message}</Notice>}
      <section aria-label="Log your weight" className={`${cardClass} p-4 sm:p-5`}>
        <WeighInForm unit={unit} latestKg={trend?.latest?.weight_kg} onSaved={setMessage} />
      </section>
      <WeightHistory unit={unit} onChanged={setMessage} />
    </>
  );
};
