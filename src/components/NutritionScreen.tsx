import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useDeleteFood, useFoodDay, useFoodWeek } from '../hooks/useFood';
import { useActivePlan } from '../hooks/usePlan';
import { isLocalISO, localDateISO } from '../lib/dates';
import { groupByMeal, mealForTime, sumNutrients } from '../lib/nutrition';
import { MEAL_TYPES, type FoodEntry, type MealEstimate, type MealType } from '../types/nutrition';
import { Notice } from './form';
import { DayRibbon } from './nutrition/DayRibbon';
import { DayTotalsCard, NoPlan } from './nutrition/DayTotalsCard';
import { EstimateDialog } from './nutrition/EstimateDialog';
import { FoodDialog } from './nutrition/FoodDialog';
import { MealEstimator } from './nutrition/MealEstimator';
import { MealSection } from './nutrition/MealSection';
import { WeekStrip } from './nutrition/WeekStrip';
import { ConfirmDialog, Icon, LoadError, Loading, mainButton, pageClass } from './ui';

type Dialog =
  | { kind: 'add'; mealType: MealType }
  | { kind: 'edit'; entry: FoodEntry }
  | { kind: 'delete'; entry: FoodEntry }
  | { kind: 'estimate'; estimate: MealEstimate };

export const NutritionScreen: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const today = localDateISO();
  const asked = params.get('date') ?? '';
  const day = isLocalISO(asked) && asked <= today ? asked : today;

  const food = useFoodDay(day);
  const plan = useActivePlan();
  const week = useFoodWeek(day);
  const remove = useDeleteFood();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [mealText, setMealText] = useState('');

  const selectDay = (next: string) => {
    setMessage(null);
    setParams(next === today ? {} : { date: next }, { replace: true });
  };
  const open = (next: Dialog) => {
    setMessage(null);
    setDialog(next);
  };
  const close = () => setDialog(null);
  const saved = (text: string) => {
    close();
    setMessage(text);
  };

  const entries = food.data ?? [];
  const meals = groupByMeal(entries);
  // A past day is compared only with the plan that was active then.
  const isPast = day < today;
  const source = isPast ? week : plan;
  const targets = (isPast ? week.data?.days.find(({ date }) => date === day)?.target : plan.data) ?? null;

  return (
    <div className={pageClass}>
      <DayRibbon day={day} today={today} onChange={selectDay} />
      {message && <Notice kind="success">{message}</Notice>}

      {food.isPending ? (
        <Loading label="Loading your food…" />
      ) : !food.data ? (
        <LoadError what="your food" error={food.error} onRetry={food.refetch} />
      ) : (
        <DayTotalsCard totals={sumNutrients(entries)} entries={entries.length} targets={targets}>
          {source.isPending ? (
            <p role="status" className="text-xs text-outline">Loading your plan…</p>
          ) : source.data === undefined ? (
            <LoadError what="your plan" error={source.error} onRetry={source.refetch} />
          ) : isPast ? (
            <p className="text-xs text-outline">No plan was active on this day.</p>
          ) : (
            <NoPlan />
          )}
        </DayTotalsCard>
      )}

      <MealEstimator text={mealText} onTextChange={setMealText} onEstimate={(estimate) => open({ kind: 'estimate', estimate })} />

      {food.data && (
        <section className="space-y-2.5">
          <h2 className="font-headline text-lg font-bold">Meals</h2>
          {MEAL_TYPES.map((type) => (
            <MealSection key={type} type={type} entries={meals[type]}
              onAdd={() => open({ kind: 'add', mealType: type })}
              onEdit={(entry) => open({ kind: 'edit', entry })}
              onDelete={(entry) => open({ kind: 'delete', entry })} />
          ))}
        </section>
      )}

      <WeekStrip day={day} today={today} onSelect={selectDay} />

      <div className="sticky bottom-24 md:bottom-6 z-30 flex justify-end pointer-events-none">
        <button type="button" onClick={() => open({ kind: 'add', mealType: mealForTime() })} className={`${mainButton} pointer-events-auto`}>
          <Icon name="add" /> Quick log
        </button>
      </div>

      {dialog?.kind === 'add' && <FoodDialog day={day} mealType={dialog.mealType} onClose={close} onSaved={saved} />}
      {dialog?.kind === 'edit' && (
        <FoodDialog entry={dialog.entry} day={day} mealType="snack" onClose={close} onSaved={saved} />
      )}
      {dialog?.kind === 'estimate' && (
        <EstimateDialog estimate={dialog.estimate} day={day} mealType={mealForTime()} onClose={close}
          onSaved={(text) => {
            setMealText('');
            saved(text);
          }} />
      )}
      {dialog?.kind === 'delete' && (
        <ConfirmDialog title="Delete this food?" confirmLabel="Delete" onClose={close}
          onConfirm={() => remove.mutateAsync(dialog.entry.id)}>
          {`“${dialog.entry.name}” will be removed from your log.`}
        </ConfirmDialog>
      )}
    </div>
  );
};
