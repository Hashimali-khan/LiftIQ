import React from 'react';
import { Link } from 'react-router-dom';
import { usePlateaus, useSuggestions } from '../hooks/useCoach';
import { useFoodDay } from '../hooks/useFood';
import { useActivePlan } from '../hooks/usePlan';
import { useProfile } from '../hooks/useProfile';
import { useDashboard } from '../hooks/useStats';
import { formatTarget, plateauTitle } from '../lib/coach';
import { formatDay, formatMinutes, localDateISO } from '../lib/dates';
import { sumNutrients } from '../lib/nutrition';
import { dayStatus, fuelRing, greeting, sessionRing, tonnageRing } from '../lib/today';
import { formatWeight, formatWeightChange, type WeightUnit } from '../lib/units';
import type { Dashboard } from '../types/stats';
import { MuscleBars } from './charts/MuscleBars';
import { StatTile } from './charts/StatTile';
import { MacroCard } from './today/MacroCard';
import { RingsCard } from './today/RingsCard';
import { TemplateCarousel } from './today/TemplateCarousel';
import { WaterCard } from './today/WaterCard';
import { cardClass, Icon, LoadError, Loading, pageClass } from './ui';

export const TodayScreen: React.FC = () => {
  const { displayName, unit } = useProfile();
  const today = localDateISO();
  const dashboard = useDashboard();
  const food = useFoodDay(today);
  const plan = useActivePlan();
  const board = dashboard.data;

  return (
    <div className={pageClass}>
      <section className="relative overflow-hidden rounded-2xl bg-surface-container-low p-4 sm:p-5 shadow-xl border border-surface-container-high">
        <div aria-hidden className="absolute -right-8 -top-8 w-36 h-36 bg-primary-container/10 rounded-full blur-2xl" />
        <p className="relative text-xs text-outline">{formatDay(today)}</p>
        <h1 className="relative font-headline text-2xl sm:text-3xl font-bold tracking-tight break-words">{`${greeting()}, ${displayName}`}</h1>
        {board && (
          <div className="relative flex flex-wrap gap-2 mt-3 font-headline text-xs font-bold">
            <span className="px-3 py-1 rounded-full bg-secondary/10 border border-secondary/30 text-secondary break-words min-w-0">{dayStatus(board)}</span>
            <span className="px-3 py-1 rounded-full bg-surface-container-high border border-primary-container/40 text-primary-container">
              {board.streak_days === 0
                ? 'Log something to start a streak'
                : `${board.streak_days}-day streak${board.logged_today ? '' : ' · log today to keep it'}`}
            </span>
          </div>
        )}
      </section>

      {dashboard.isPending || food.isPending || plan.isPending ? (
        <Loading label="Loading your day…" />
      ) : !board ? (
        <LoadError what="your day" error={dashboard.error} onRetry={dashboard.refetch} />
      ) : !food.data ? (
        <LoadError what="your food" error={food.error} onRetry={food.refetch} />
      ) : plan.data === undefined ? (
        <LoadError what="your plan" error={plan.error} onRetry={plan.refetch} />
      ) : (
        <Rings board={board} eaten={sumNutrients(food.data).calories} target={plan.data?.calories ?? null} />
      )}

      {board && <Tiles board={board} unit={unit} />}

      <TemplateCarousel session={board?.session} />

      {board && (
        <section aria-label="This week by muscle group" className={`${cardClass} p-4 sm:p-5 space-y-3`}>
          <div>
            <h2 className="font-headline text-lg font-bold">This week by muscle group</h2>
            <p className="text-xs text-outline">Weight × reps of working sets since Monday</p>
          </div>
          {board.week.muscles.length > 0
            ? <MuscleBars muscles={board.week.muscles} unit={unit} />
            : <p className="text-sm text-outline">No sets logged this week yet.</p>}
        </section>
      )}

      <WaterCard day={today} weightKg={board && (board.latest_weight?.weight_kg ?? null)} />
      {food.data && <MacroCard totals={sumNutrients(food.data)} targets={plan.data ?? null} />}

      <CoachCard unit={unit} />
    </div>
  );
};

/** The first stalled lift or weight, else the top suggestion, else an invitation to ask. */
const CoachCard: React.FC<{ unit: WeightUnit }> = ({ unit }) => {
  const plateaus = usePlateaus();
  const suggestions = useSuggestions();
  const alert = plateaus.data?.[0];
  const suggestion = suggestions.data?.[0];
  if (!alert && !suggestion && (plateaus.isError || suggestions.isError)) {
    return (
      <LoadError what="your coach's suggestions" error={plateaus.error ?? suggestions.error}
        onRetry={() => Promise.all([plateaus.refetch(), suggestions.refetch()])} />
    );
  }
  const card = alert
    ? { to: '/coach?tab=plateau', label: 'Plateau alert', title: plateauTitle(alert), text: alert.advice }
    : suggestion
      ? {
          to: '/coach?tab=overload', label: 'Next workout',
          title: `${suggestion.lift.exercise_name}: ${formatTarget(suggestion, unit)}`, text: suggestion.reason,
        }
      : { to: '/coach', label: 'Vortex AI', title: 'Ask your coach', text: 'Questions about training, food or recovery? Start a chat.' };
  return (
    <Link to={card.to} className={`${cardClass} relative overflow-hidden p-4 sm:p-5 flex items-center justify-between gap-3 group hover:border-primary-container/50 transition-colors`}>
      <span aria-hidden className="absolute inset-0 bg-cover bg-center opacity-30" style={{ backgroundImage: "url('/coach.jpg')" }} />
      <span aria-hidden className="absolute inset-0 bg-gradient-to-r from-surface-container-low via-surface-container-low/85 to-transparent" />
      <span className="relative min-w-0">
        <span className={`block font-headline text-[10px] font-bold uppercase tracking-wider ${alert ? 'text-error' : 'text-secondary'}`}>{card.label}</span>
        <span className="block font-headline text-base font-bold break-words">{card.title}</span>
        <span className="block text-xs text-on-surface-variant mt-0.5 break-words">{card.text}</span>
      </span>
      <Icon name="arrow_forward" className="relative text-[20px] text-primary-container" />
    </Link>
  );
};

const Rings: React.FC<{ board: Dashboard; eaten: number; target: number | null }> = ({ board, eaten, target }) => {
  const left = target === null ? null : Math.round(target - eaten);
  return (
    <RingsCard
      rings={[['Session', sessionRing(board)], ['Tonnage', tonnageRing(board)], ['Fueling', fuelRing(eaten, target)]]}
      centre={left === null
        ? { label: 'Eaten', value: Math.round(eaten).toLocaleString(), unit: 'kcal' }
        : { label: left >= 0 ? 'Remaining' : 'Over by', value: Math.abs(left).toLocaleString(), unit: 'kcal' }}
    />
  );
};

const Tiles: React.FC<{ board: Dashboard; unit: WeightUnit }> = ({ board, unit }) => {
  const { week, last_session: last, latest_weight: weight } = board;
  return (
    <dl className="grid grid-cols-2 gap-2.5">
      <StatTile label="Volume this week" icon="fitness_center" value={formatWeight(week.volume_kg, unit, 0)}
        detail={`${formatWeight(week.previous_volume_kg, unit, 0)} in all of last week`} />
      <StatTile label="Last workout" icon="timer" value={last ? formatMinutes(last.minutes) : '–'}
        detail={last ? `${last.name}, ${formatDay(last.started_at)}` : 'None finished yet'} />
      <StatTile label="Latest weight" icon="monitor_weight" value={weight ? formatWeight(weight.weight_kg, unit) : '–'}
        detail={weight
          ? [weight.change_kg !== null && formatWeightChange(weight.change_kg, unit), formatDay(weight.measured_on)].filter(Boolean).join(' · ')
          : <Link to="/analytics" className="text-primary font-bold hover:underline">Log a weigh-in</Link>} />
      <StatTile label="Sets today" icon="checklist" value={board.sets_planned > 0 ? `${board.sets_done} / ${board.sets_planned}` : '0'}
        detail={board.session?.name ?? 'No workout yet'} />
    </dl>
  );
};
