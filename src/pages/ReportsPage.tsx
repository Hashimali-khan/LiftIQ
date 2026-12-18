import React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChartCard, LegendItem } from '../components/charts/ChartCard';
import { ColumnChart } from '../components/charts/ColumnChart';
import { MuscleBars } from '../components/charts/MuscleBars';
import { StatTile } from '../components/charts/StatTile';
import { TimeChart } from '../components/charts/TimeChart';
import { Notice } from '../components/form';
import { cardClass, Chip, Empty, Icon, iconButton, LoadError, Loading, mainButton, pageClass } from '../components/ui';
import { useProfile } from '../hooks/useProfile';
import { useDownloadReport, useReport, useReportSummary } from '../hooks/useStats';
import { addDaysISO, isLocalISO, localDateISO } from '../lib/dates';
import { errorMessage } from '../lib/errors';
import { partLabel, partTitle, periodTitle, reportStats } from '../lib/report';
import { formatWeight, fromKg, type WeightUnit } from '../lib/units';
import type { Period, Report } from '../types/stats';

const kcal = (value: number | null) => (value === null ? '–' : `${Math.round(value).toLocaleString()} kcal`);

export const ReportsPage: React.FC = () => {
  const { unit } = useProfile();
  const [params, setParams] = useSearchParams();
  const period: Period = params.get('period') === 'month' ? 'month' : 'week';
  const today = localDateISO();
  const asked = params.get('day') ?? '';
  const day = isLocalISO(asked) && asked <= today ? asked : today;
  const { data: report, isPending, isPlaceholderData, error, refetch } = useReport(period, day);
  const download = useDownloadReport();

  const go = (nextPeriod: Period, nextDay: string) => {
    download.reset();
    setParams({ period: nextPeriod, ...(nextDay < today ? { day: nextDay } : {}) }, { replace: true });
  };
  const name = period === 'week' ? 'week' : 'month';

  return (
    <div className={pageClass}>
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-headline text-2xl font-bold">Reports</h1>
        <div role="group" aria-label="Period" className="flex gap-2">
          <Chip active={period === 'week'} onClick={() => go('week', day)}>Weekly</Chip>
          <Chip active={period === 'month'} onClick={() => go('month', day)}>Monthly</Chip>
        </div>
      </div>

      {isPending ? (
        <Loading label="Building your report…" />
      ) : !report ? (
        <>
          <LoadError what="this report" error={error} onRetry={refetch} />
          {day !== today && <button type="button" className="text-xs font-bold text-primary cursor-pointer" onClick={() => go(period, today)}>{`Go to this ${name}`}</button>}
        </>
      ) : (
        <>
          <div className={`${cardClass} p-2 flex items-center justify-between gap-2`}>
            <button type="button" aria-label={`Previous ${name}`} disabled={isPlaceholderData} className={iconButton}
              onClick={() => go(period, addDaysISO(report.start, -1))}><Icon name="chevron_left" /></button>
            <div className="text-center" aria-live="polite">
              <h2 className="font-headline text-base font-bold">{periodTitle(report.period, report.start, report.end)}</h2>
              {!report.complete && <p className="text-xs text-outline">{`Still running. Compared with the whole ${report.period} before.`}</p>}
            </div>
            <button type="button" aria-label={`Next ${name}`} disabled={isPlaceholderData || !report.complete} className={iconButton}
              onClick={() => go(period, addDaysISO(report.end, 1))}><Icon name="chevron_right" /></button>
          </div>
          <div aria-busy={isPlaceholderData} className={`space-y-5 transition-opacity ${isPlaceholderData ? 'opacity-60' : ''}`}>
            <ReportBody report={report} unit={unit} />
          </div>
          {download.isError && <Notice kind="error">{`The PDF was not downloaded. ${errorMessage(download.error)}`}</Notice>}
          <button type="button" disabled={download.isPending || isPlaceholderData} onClick={() => download.mutate(report)} className={`${mainButton} w-full`}>
            <Icon name="download" /> {download.isPending ? 'Creating the PDF…' : 'Download PDF'}
          </button>
        </>
      )}
    </div>
  );
};

/** Hidden when there is no summary. Plain text only: it comes from the AI. */
const SummaryCard: React.FC<{ report: Report }> = ({ report }) => {
  const { summary, writing } = useReportSummary(report);
  if (!summary) return writing ? <p role="status" className="text-center text-xs text-outline">Writing your summary…</p> : null;
  const lists = [
    { title: 'Wins', icon: 'emoji_events', lines: summary.wins },
    { title: 'Focus areas', icon: 'target', lines: summary.focus_areas },
  ].filter(({ lines }) => lines.length > 0);
  return (
    <section className={`${cardClass} p-4 sm:p-5 space-y-4`}>
      <h2 className="font-headline text-base font-bold flex items-center gap-2"><Icon name="auto_awesome" className="text-[18px] text-secondary" /> Summary</h2>
      <p className="text-sm text-on-surface-variant break-words">{summary.summary}</p>
      {lists.length > 0 && (
        <div className="grid sm:grid-cols-2 gap-4">
          {lists.map(({ title, icon, lines }) => (
            <div key={title}>
              <h3 className="font-headline text-sm font-bold flex items-center gap-1.5"><Icon name={icon} className="text-[16px] text-primary-container" /> {title}</h3>
              <ul className="mt-1.5 space-y-1.5 list-disc pl-5 text-sm text-on-surface-variant">
                {lines.map((line) => <li key={line} className="break-words">{line}</li>)}
              </ul>
            </div>
          ))}
        </div>
      )}
      <p className="text-xs text-outline">Written by AI from the numbers below.</p>
    </section>
  );
};

const ReportBody: React.FC<{ report: Report; unit: WeightUnit }> = ({ report, unit }) => {
  const { current, previous, parts, muscles, volume_change_percent } = report.metrics;
  if (current.sessions + current.logged_food_days + current.weigh_ins === 0) {
    return (
      <Empty>
        {`Nothing was logged in this ${report.period}. `}
        {!report.complete && <Link to="/today" className="text-primary font-bold hover:underline">Start on Today</Link>}
      </Empty>
    );
  }
  const each = report.period === 'week' ? 'day' : 'week';
  const weighed = parts.filter((part) => part.weight_avg_kg !== null);

  return (
    <>
      <SummaryCard report={report} />

      <dl className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        {reportStats(current, previous, volume_change_percent, unit).map(({ label, icon, value, delta, note }) => (
          <StatTile key={label} label={label} icon={icon} value={value}
            detail={<>
              <span className="block">{delta === null ? `No comparison with the ${report.period} before` : `${delta} vs ${report.period} before`}</span>
              {note && <span className="block text-outline">{note}</span>}
            </>} />
        ))}
      </dl>

      {current.volume_kg > 0 && (
        <ChartCard title={`Volume per ${each}`} note={`Weight × reps of working sets, in ${unit}.`}
          table={{
            columns: [each === 'day' ? 'Day' : 'Week', 'Volume', 'Workouts', 'Sets', 'PRs'],
            rows: parts.map((part) => [partTitle(part), formatWeight(part.volume_kg, unit, 0), part.sessions, part.working_sets, part.prs]),
          }}>
          <ColumnChart columns={parts.map((part) => ({
            label: partLabel(report.period, part),
            title: partTitle(part),
            value: fromKg(part.volume_kg, unit, 0),
            rows: [{ label: 'volume', value: formatWeight(part.volume_kg, unit, 0) }, { label: 'working sets', value: String(part.working_sets) }],
          }))} />
        </ChartCard>
      )}

      {muscles.length > 0 && (
        <ChartCard title="Volume by muscle group"><MuscleBars muscles={muscles} unit={unit} /></ChartCard>
      )}

      {current.logged_food_days > 0 && (
        <ChartCard title={each === 'day' ? 'Calories per day' : 'Average calories per logged day'}
          note={current.adherence_percent === null ? 'No plan was active on these days.' : undefined}
          table={{
            columns: [each === 'day' ? 'Day' : 'Week', 'Calories', 'Target'],
            rows: parts.map((part) => [partTitle(part), kcal(part.avg_calories), kcal(part.avg_target_calories)]),
          }}>
          <ColumnChart columns={parts.map((part) => ({
            label: partLabel(report.period, part),
            title: partTitle(part),
            value: part.avg_calories,
            target: part.avg_target_calories,
            rows: part.avg_calories === null ? [{ label: 'logged', value: 'Nothing' }] : [
              { label: 'eaten', value: kcal(part.avg_calories) },
              ...(part.avg_target_calories === null ? [] : [{ label: 'target', value: kcal(part.avg_target_calories) }]),
            ],
          }))} />
          {current.avg_target_calories !== null && (
            <div className="flex gap-4">
              <LegendItem mark="bar">Eaten</LegendItem>
              <LegendItem mark="dashed">{`Target (${kcal(current.avg_target_calories)})`}</LegendItem>
            </div>
          )}
        </ChartCard>
      )}

      {weighed.length > 1 && (
        <ChartCard title={each === 'day' ? 'Body weight' : 'Average body weight per week'} note={`In ${unit}.`}
          table={{
            columns: [each === 'day' ? 'Day' : 'Week', 'Weight'],
            rows: weighed.map((part) => [partTitle(part), formatWeight(part.weight_avg_kg!, unit)]),
          }}>
          <TimeChart points={weighed.map((part) => ({
            id: part.start,
            date: part.start,
            line: fromKg(part.weight_avg_kg!, unit, 2),
            title: partTitle(part),
            rows: [{ label: each === 'day' ? 'weigh-in' : 'average', value: formatWeight(part.weight_avg_kg!, unit) }],
          }))} />
        </ChartCard>
      )}
    </>
  );
};
