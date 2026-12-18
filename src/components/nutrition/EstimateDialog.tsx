import { zodResolver } from '@hookform/resolvers/zod';
import React, { useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { useSaveFood } from '../../hooks/useFood';
import { localDateISO } from '../../lib/dates';
import { errorMessage } from '../../lib/errors';
import { estimateSchema, toNumber, type EstimateForm } from '../../lib/foodSchema';
import { sumNutrients } from '../../lib/nutrition';
import { MEAL_LABELS, MEAL_TYPES, type MealEstimate, type MealType, type Nutrients } from '../../types/nutrition';
import { Field, inputClass, Notice } from '../form';
import { Icon, iconButton, mainButton, Modal } from '../ui';
import { NUTRIENT_FIELDS } from './FoodDialog';

interface EstimateDialogProps {
  estimate: MealEstimate;
  day: string;
  mealType: MealType;
  onClose: () => void;
  onSaved: (message: string) => void;
}

const plural = (count: number) => `${count} ${count === 1 ? 'food' : 'foods'}`;

/** Nothing from the AI is saved before the user has seen it here and confirmed. */
export const EstimateDialog: React.FC<EstimateDialogProps> = ({ estimate, day, mealType, onClose, onSaved }) => {
  const save = useSaveFood();
  const { register, control, handleSubmit, watch, formState: { errors } } = useForm<EstimateForm>({
    resolver: zodResolver(estimateSchema),
    defaultValues: {
      meal_type: mealType,
      eaten_on: day,
      items: estimate.items.map(({ weight_g, ...item }) => ({
        ...item,
        name: weight_g > 0 ? `${item.name.slice(0, 180)} (${Math.round(weight_g)} g)` : item.name,
      })),
    },
  });
  const { fields, remove } = useFieldArray({ control, name: 'items' });
  // One id per row for as long as the dialog is open, so trying again cannot save a row twice.
  const [ids] = useState(() => new Map<string, string>());
  const idOf = (key: string) => {
    if (!ids.has(key)) ids.set(key, crypto.randomUUID());
    return ids.get(key)!;
  };

  const numbers = watch('items').map((item): Nutrients => ({
    calories: toNumber(item.calories) ?? 0,
    protein_g: toNumber(item.protein_g) ?? 0,
    carbs_g: toNumber(item.carbs_g) ?? 0,
    fat_g: toNumber(item.fat_g) ?? 0,
    fiber_g: toNumber(item.fiber_g) ?? 0,
  }));
  const total = sumNutrients(numbers);

  const onSubmit = handleSubmit(({ meal_type, eaten_on, items }) =>
    save.mutate(
      items.map((item, index) => ({ ...item, id: idOf(fields[index].id), meal_type, eaten_on, source: 'ai' as const })),
      { onSuccess: () => onSaved(`${plural(items.length)} added to ${MEAL_LABELS[meal_type].toLowerCase()}.`) }
    )
  );

  return (
    <Modal title="Check the estimate" onClose={onClose} busy={save.isPending}>
      <p className="text-xs text-outline">These are AI estimates. Correct anything that looks wrong. Nothing is saved yet.</p>
      <form noValidate onSubmit={onSubmit} className="space-y-4">
        <ul className="space-y-3">
          {fields.map((field, index) => (
            <li key={field.id} className="p-3 rounded-xl border border-surface-container-high space-y-3">
              <div className="flex items-end gap-2">
                <div className="flex-1 min-w-0">
                  <Field label={`Food ${index + 1}`} error={errors.items?.[index]?.name?.message}>
                    {(props) => <input {...props} {...register(`items.${index}.name`)} autoComplete="off" className={inputClass} />}
                  </Field>
                </div>
                <button type="button" aria-label={`Remove food ${index + 1}`} disabled={fields.length === 1 || save.isPending}
                  onClick={() => remove(index)} className={iconButton}>
                  <Icon name="delete" />
                </button>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                {NUTRIENT_FIELDS.map(({ name, label }) => (
                  <Field key={name} label={label} error={errors.items?.[index]?.[name]?.message}>
                    {(props) => (
                      <input {...props} {...register(`items.${index}.${name}`, { setValueAs: toNumber })} inputMode="decimal"
                        autoComplete="off" className={`${inputClass} !px-2.5`} />
                    )}
                  </Field>
                ))}
              </div>
            </li>
          ))}
        </ul>
        <p className="text-sm font-bold">
          {`Total: ${Math.round(total.calories)} kcal · ${total.protein_g} g protein · ${total.carbs_g} g carbs · ${total.fat_g} g fat · ${total.fiber_g} g fiber`}
        </p>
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
          {save.isPending ? 'Saving…' : `Save ${plural(fields.length)}`}
        </button>
      </form>
    </Modal>
  );
};
