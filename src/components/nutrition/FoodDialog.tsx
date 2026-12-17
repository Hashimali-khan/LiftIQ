import { zodResolver } from '@hookform/resolvers/zod';
import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useSaveFood } from '../../hooks/useFood';
import { localDateISO } from '../../lib/dates';
import { errorMessage } from '../../lib/errors';
import { foodSchema, toNumber, type FoodForm } from '../../lib/foodSchema';
import { nameWithServings, scaleNutrients } from '../../lib/nutrition';
import { MEAL_LABELS, MEAL_TYPES, type Food, type FoodEntry, type MealType } from '../../types/nutrition';
import { Field, inputClass, Notice } from '../form';
import { mainButton, Modal } from '../ui';
import { FoodPicker } from './FoodPicker';

export const NUTRIENT_FIELDS = [
  { name: 'calories', label: 'Calories', unit: 'kcal' },
  { name: 'protein_g', label: 'Protein', unit: 'g' },
  { name: 'carbs_g', label: 'Carbs', unit: 'g' },
  { name: 'fat_g', label: 'Fat', unit: 'g' },
  { name: 'fiber_g', label: 'Fiber', unit: 'g' },
] as const;

interface FoodDialogProps {
  /** Edit this entry. Without it, a new one is added. */
  entry?: FoodEntry;
  day: string;
  mealType: MealType;
  onClose: () => void;
  onSaved: (message: string) => void;
}

export const FoodDialog: React.FC<FoodDialogProps> = ({ entry, day, mealType, onClose, onSaved }) => {
  const save = useSaveFood();
  // Kept while the dialog is open, so trying again cannot log the food twice.
  const [id] = useState(() => entry?.id ?? crypto.randomUUID());
  const [serving, setServing] = useState<string>();
  const { register, handleSubmit, reset, getValues, watch, formState: { errors } } = useForm<FoodForm>({
    resolver: zodResolver(foodSchema),
    defaultValues: {
      name: entry?.name ?? '',
      calories: entry?.calories,
      protein_g: entry?.protein_g,
      carbs_g: entry?.carbs_g,
      fat_g: entry?.fat_g,
      fiber_g: entry?.fiber_g ?? 0,
      meal_type: entry ? entry.meal_type ?? 'snack' : mealType,
      eaten_on: entry?.eaten_on ?? day,
      servings: 1,
    },
  });

  const pick = ({ name, serving: size, calories, protein_g, carbs_g, fat_g, fiber_g }: Food) => {
    setServing(size);
    reset({ ...getValues(), name, calories, protein_g, carbs_g, fat_g, fiber_g, servings: 1 });
  };

  const onSubmit = handleSubmit(({ servings, name, meal_type, eaten_on, ...nutrients }) =>
    save.mutate(
      [{
        id, meal_type, eaten_on,
        name: nameWithServings(name, servings),
        ...scaleNutrients(nutrients, servings),
        source: entry?.source ?? 'manual',
      }],
      { onSuccess: () => onSaved(entry ? `${name} updated.` : `${name} added to ${MEAL_LABELS[meal_type].toLowerCase()}.`) }
    )
  );

  const [calories, servings] = watch(['calories', 'servings']);
  const total = calories >= 0 && servings > 0 && servings !== 1 ? `${Math.round(calories * servings)} kcal in total` : undefined;

  return (
    <Modal title={entry ? 'Edit food' : 'Quick log'} onClose={onClose} busy={save.isPending}>
      {!entry && <FoodPicker onPick={pick} />}
      <form noValidate onSubmit={onSubmit} className="space-y-4">
        <Field label="Food" error={errors.name?.message} hint={serving && `One serving: ${serving}`}>
          {(props) => <input {...props} {...register('name')} autoComplete="off" className={inputClass} />}
        </Field>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {NUTRIENT_FIELDS.map(({ name, label, unit }) => (
            <Field key={name} label={`${label} (${unit})`} error={errors[name]?.message}>
              {(props) => (
                <input {...props} {...register(name, { setValueAs: toNumber })} inputMode="decimal" autoComplete="off" className={inputClass} />
              )}
            </Field>
          ))}
          {!entry && (
            <Field label="Servings" error={errors.servings?.message} hint={total}>
              {(props) => (
                <input {...props} {...register('servings', { setValueAs: toNumber })} inputMode="decimal" autoComplete="off" className={inputClass} />
              )}
            </Field>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Meal" error={errors.meal_type?.message}>
            {(props) => (
              <select {...props} {...register('meal_type')} className={inputClass}>
                {MEAL_TYPES.map((type) => <option key={type} value={type}>{MEAL_LABELS[type]}</option>)}
              </select>
            )}
          </Field>
          <Field label="Date" error={errors.eaten_on?.message}>
            {(props) => <input {...props} {...register('eaten_on')} type="date" max={localDateISO()} className={inputClass} />}
          </Field>
        </div>
        {save.isError && <Notice kind="error">{`Not saved. ${errorMessage(save.error)}`}</Notice>}
        <button type="submit" disabled={save.isPending} className={`${mainButton} w-full`}>
          {save.isPending ? 'Saving…' : entry ? 'Save changes' : 'Add food'}
        </button>
      </form>
    </Modal>
  );
};
