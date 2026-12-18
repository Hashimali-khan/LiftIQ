import React, { useMemo, useState } from 'react';
import commonFoods from '../../data/common-foods.json';
import { useRecentFoods } from '../../hooks/useFood';
import { errorMessage } from '../../lib/errors';
import { distinctFoods } from '../../lib/nutrition';
import type { Food } from '../../types/nutrition';
import { inputClass } from '../form';

const COMMON: Food[] = commonFoods;
const heading = 'sticky top-0 bg-surface-container-lowest px-3 py-1.5 font-headline text-[10px] font-bold uppercase tracking-wider text-outline';

const matches = (food: Food, search: string) =>
  search.toLowerCase().split(/\s+/).every((word) => food.name.toLowerCase().includes(word));

/** Foods logged before, then everyday foods. Choosing one fills in the form. */
export const FoodPicker: React.FC<{ onPick: (food: Food) => void }> = ({ onPick }) => {
  const recent = useRecentFoods();
  const [search, setSearch] = useState('');
  const query = search.trim();
  // While searching, look through everything that was loaded and not only the newest few.
  const recentFoods = useMemo(() => distinctFoods(recent.data ?? [], query ? 100 : 8), [recent.data, query]);
  const groups = [
    { title: 'Recent', foods: recentFoods.filter((food) => matches(food, query)) },
    { title: 'Everyday foods (typical values)', foods: COMMON.filter((food) => matches(food, query)) },
  ].filter(({ foods }) => foods.length > 0);

  return (
    <div className="space-y-2">
      <input type="search" aria-label="Search foods" placeholder="Search recent and everyday foods" value={search}
        onChange={(event) => setSearch(event.target.value)} className={inputClass} />
      {recent.isError && !recent.data && (
        <p className="text-xs text-red-300">{`Recent foods could not be loaded. ${errorMessage(recent.error)}`}</p>
      )}
      <div className="max-h-44 overflow-y-auto rounded-xl border border-surface-container-high bg-surface-container-lowest">
        {groups.length === 0 && <p className="p-3 text-xs text-outline">No match. Enter the values below.</p>}
        {groups.map(({ title, foods }) => (
          <section key={title} aria-label={title}>
            <h3 className={heading}>{title}</h3>
            <ul>
              {foods.map((food) => (
                <li key={food.name}>
                  <button type="button" onClick={() => onPick(food)}
                    className="w-full flex items-center justify-between gap-3 px-3 py-2 text-left hover:bg-surface-container cursor-pointer">
                    <span className="min-w-0 text-sm truncate">
                      {food.name}
                      {food.serving && <span className="text-xs text-outline">{` · ${food.serving}`}</span>}
                    </span>
                    <span className="shrink-0 font-headline text-xs text-on-surface-variant tabular-nums">{`${Math.round(food.calories)} kcal`}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
};
