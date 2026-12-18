import React from 'react';
import { GOALS } from '../../lib/profileSchema';
import type { WeightUnit } from '../../lib/units';
import type { NutritionPlan } from '../../types/nutrition';
import { cardClass } from '../ui';
import { formatPace } from './GoalPicker';
import { Badge, MacroTile, MACROS } from './MacroTile';

const KCAL_PER_GRAM = { protein_g: 4, carbs_g: 4, fat_g: 9 };

export const planTitle = (plan: NutritionPlan, unit: WeightUnit) => {
  const goal = GOALS.find(({ value }) => value === plan.goal)?.label ?? plan.goal;
  return plan.pace_kg_per_week > 0 ? `${goal}, ${formatPace(plan.pace_kg_per_week, unit)}` : goal;
};

export const SourceBadge: React.FC<{ source: NutritionPlan['source'] }> = ({ source }) =>
  source === 'ai' ? <Badge icon="auto_awesome">AI</Badge> : <Badge icon="calculate">Baseline</Badge>;

/** Plain text only: the explanation and tips may come from the AI. */
export const PlanCard: React.FC<{ plan: NutritionPlan; unit: WeightUnit }> = ({ plan, unit }) => (
  <section aria-label="Your nutrition plan" className={`${cardClass} p-5 space-y-4`}>
    <div className="flex items-start justify-between gap-3">
      <p className="font-headline text-sm font-bold text-on-surface-variant">{planTitle(plan, unit)}</p>
      <SourceBadge source={plan.source} />
    </div>
    <p>
      <span className="font-headline text-5xl font-bold tracking-tight tabular-nums">{plan.calories.toLocaleString()}</span>
      <span className="text-sm text-outline"> kcal per day</span>
    </p>
    <dl className="grid grid-cols-2 gap-2.5">
      {MACROS.map(({ key, label, bar }) => {
        const share = key === 'fiber_g' ? null : Math.round((100 * KCAL_PER_GRAM[key] * plan[key]) / plan.calories);
        return (
          <MacroTile key={key} label={label} bar={bar} grams={plan[key]} percent={share}
            percentLabel={share === null ? undefined : `${share}% of kcal`} />
        );
      })}
    </dl>
    {plan.explanation && <p className="text-sm text-on-surface-variant whitespace-pre-line break-words">{plan.explanation}</p>}
    {plan.tips.length > 0 && (
      <ul className="list-disc pl-5 space-y-1.5 text-sm marker:text-primary-container">
        {plan.tips.map((tip) => <li key={tip} className="break-words">{tip}</li>)}
      </ul>
    )}
    <p className="text-xs text-outline">
      {`Estimated need at your activity level: ${plan.tdee.toLocaleString()} kcal a day. These numbers are estimates, not medical advice.`}
    </p>
  </section>
);
