import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Notice } from '../components/form';
import { GoalPicker } from '../components/nutrition/GoalPicker';
import { PlanCard } from '../components/nutrition/PlanCard';
import { PlanHistory } from '../components/nutrition/PlanHistory';
import { cardClass, Empty, Icon, LoadError, Loading, mainButton, pageClass } from '../components/ui';
import { useMe } from '../hooks/useMe';
import { useActivePlan, useGeneratePlan, usePlanPreview, type GoalChoice } from '../hooks/usePlan';
import { useProfile } from '../hooks/useProfile';
import { errorMessage } from '../lib/errors';
import { isPlanOutdated } from '../lib/nutrition';
import { PACE_LIMITS } from '../lib/profileSchema';
import { formatWeight } from '../lib/units';

export const NutritionPlanPage: React.FC = () => {
  const { profile, unit } = useProfile();
  const { data: me } = useMe();
  const active = useActivePlan();
  const generate = useGeneratePlan();
  // Only what the user has changed here. Otherwise the picker follows the active plan.
  const [changed, setChanged] = useState<GoalChoice | null>(null);

  const plan = active.data;
  const saved: GoalChoice | null = plan
    ? { goal: plan.goal, pace_kg_per_week: plan.pace_kg_per_week }
    : profile?.goal ? { goal: profile.goal, pace_kg_per_week: profile.pace_kg_per_week ?? PACE_LIMITS[profile.goal]?.initial ?? 0 } : null;
  const choice = changed ?? saved;
  const preview = usePlanPreview(choice);

  const submit = (next: GoalChoice) => generate.mutate(next, {
    onSuccess: () => {
      setChanged(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
  });

  const planWeight = plan?.inputs_snapshot.weight_kg;
  const latestWeight = me?.latest_weight?.weight_kg;
  const outdated = planWeight !== undefined && latestWeight !== undefined && isPlanOutdated(planWeight, latestWeight);

  return (
    <div className={pageClass}>
      <Link to="/nutrition" className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline">
        <Icon name="chevron_left" className="text-[16px]" /> Food log
      </Link>

      {generate.isPending && (
        <p role="status" className={`${cardClass} p-4 text-sm`}>Creating your plan… This can take up to half a minute.</p>
      )}
      {generate.isSuccess && !generate.isPending && <Notice kind="success">Your new plan is saved and active.</Notice>}
      {generate.isError && <Notice kind="error">{`No new plan was confirmed. ${errorMessage(generate.error)}`}</Notice>}

      {outdated && plan && !generate.isPending && (
        <div role="status" className="p-4 rounded-2xl border border-primary-container/50 bg-primary-container/10 space-y-3">
          <p className="text-sm">
            {`Your weight changed from ${formatWeight(planWeight, unit)} to ${formatWeight(latestWeight, unit)} since this plan was made. Regenerate it?`}
          </p>
          <button type="button" className={mainButton}
            onClick={() => submit({ goal: plan.goal, pace_kg_per_week: plan.pace_kg_per_week })}>
            Regenerate plan
          </button>
        </div>
      )}

      {active.isPending ? (
        <Loading label="Loading your plan…" />
      ) : plan === undefined ? (
        <LoadError what="your plan" error={active.error} onRetry={active.refetch} />
      ) : plan ? (
        <PlanCard plan={plan} unit={unit} />
      ) : (
        <Empty>You have no nutrition plan yet. Choose a goal below.</Empty>
      )}

      <form className={`${cardClass} p-5 space-y-5`}
        onSubmit={(event) => {
          event.preventDefault();
          if (choice) submit(choice);
        }}>
        <h2 className="font-headline text-lg font-bold">{plan ? 'Change or refresh your plan' : 'Create your plan'}</h2>
        <GoalPicker goal={choice?.goal} paceKg={choice?.pace_kg_per_week ?? 0} unit={unit} disabled={generate.isPending}
          onChange={(goal, pace_kg_per_week) => setChanged({ goal, pace_kg_per_week })} />
        {choice && (
          preview.data ? (
            <p aria-live="polite" className={`text-sm text-on-surface-variant ${preview.isPlaceholderData ? 'opacity-60' : ''}`}>
              {`About ${preview.data.calories.toLocaleString()} kcal and ${preview.data.protein_g} g protein a day.`}
              {preview.data.floor_applied && ' This is the lowest target we set, so progress will be slower than this pace.'}
            </p>
          ) : preview.isError && (
            <Notice kind="error">
              {errorMessage(preview.error)} {' '}
              <Link to="/settings" className="underline font-bold">Open settings</Link>
            </Notice>
          )
        )}
        <button type="submit" disabled={!choice || generate.isPending} className={`${mainButton} w-full`}>
          {generate.isPending ? 'Creating your plan…' : plan ? 'Regenerate plan' : 'Create plan'}
        </button>
      </form>

      <PlanHistory unit={unit} disabled={generate.isPending} />
    </div>
  );
};
