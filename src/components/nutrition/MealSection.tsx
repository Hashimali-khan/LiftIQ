import React from 'react';
import { sumNutrients } from '../../lib/nutrition';
import { MEAL_LABELS, type FoodEntry, type MealType } from '../../types/nutrition';
import { cardClass, Icon, iconButton, plainButton } from '../ui';
import { Badge } from './MacroTile';

const ICONS: Record<MealType, string> = { breakfast: 'wb_twilight', lunch: 'wb_sunny', dinner: 'dinner_dining', snack: 'cookie' };

const grams = (value: number, name: string) => `${Math.round(value)} g ${name}`;

interface MealSectionProps {
  type: MealType;
  entries: FoodEntry[];
  onAdd: () => void;
  onEdit: (entry: FoodEntry) => void;
  onDelete: (entry: FoodEntry) => void;
}

export const MealSection: React.FC<MealSectionProps> = ({ type, entries, onAdd, onEdit, onDelete }) => {
  const total = sumNutrients(entries);
  return (
    <section aria-label={MEAL_LABELS[type]} className={`${cardClass} p-4 space-y-2`}>
      <div className="flex items-center gap-3">
        <span className="flex items-center justify-center w-10 h-10 shrink-0 rounded-xl bg-surface-container-high border border-surface-container-highest text-primary-container">
          <Icon name={ICONS[type]} className="text-[20px]" />
        </span>
        <div className="flex-1 min-w-0">
          <h3 className="font-headline text-base font-bold">{MEAL_LABELS[type]}</h3>
          <p className="text-xs text-outline">
            {entries.length ? `${Math.round(total.calories)} kcal · ${grams(total.protein_g, 'protein')}` : 'Nothing logged'}
          </p>
        </div>
        <button type="button" onClick={onAdd} aria-label={`Add food to ${MEAL_LABELS[type].toLowerCase()}`} className={plainButton}>
          <Icon name="add" className="text-[16px]" /> Add
        </button>
      </div>
      {entries.length > 0 && (
        <ul className="divide-y divide-surface-container-high">
          {entries.map((entry) => (
            <li key={entry.id} className="flex items-center gap-1 py-2">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium break-words">
                  {entry.name} {entry.source === 'ai' && <Badge>AI</Badge>}
                </p>
                <p className="text-[11px] text-outline">
                  {[
                    `${Math.round(entry.calories)} kcal`, grams(entry.protein_g, 'protein'), grams(entry.carbs_g, 'carbs'),
                    grams(entry.fat_g, 'fat'), grams(entry.fiber_g, 'fiber'),
                  ].join(' · ')}
                </p>
              </div>
              <button type="button" aria-label={`Edit ${entry.name}`} onClick={() => onEdit(entry)} className={iconButton}>
                <Icon name="edit" className="text-[16px]" />
              </button>
              <button type="button" aria-label={`Delete ${entry.name}`} onClick={() => onDelete(entry)} className={`${iconButton} hover:text-error`}>
                <Icon name="delete" className="text-[16px]" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
