import React from 'react';
import { Link } from 'react-router-dom';
import type { Nutrients, Targets } from '../../types/nutrition';
import { MACROS } from '../nutrition/MacroTile';
import { cardClass } from '../ui';

const PARTS = MACROS.filter(({ key }) => key !== 'fiber_g');
const KCAL_PER_GRAM = { protein_g: 4, carbs_g: 4, fat_g: 9, fiber_g: 0 };

export const MacroCard: React.FC<{ totals: Nutrients; targets: Targets | null }> = ({ totals, targets }) => {
  const kcal = PARTS.map(({ key }) => totals[key] * KCAL_PER_GRAM[key]);
  const all = kcal.reduce((sum, value) => sum + value, 0);
  return (
    <section aria-label="Macros" className={`${cardClass} p-4 sm:p-5 space-y-3`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-headline text-lg font-bold">Macros</h2>
        <Link to="/nutrition" className="text-xs font-bold text-primary hover:underline">Log food</Link>
      </div>
      <div aria-hidden className="h-2 rounded-full overflow-hidden flex gap-0.5 bg-surface-container-highest">
        {all > 0 && PARTS.map(({ key, bar }, index) => <div key={key} className={bar} style={{ width: `${(100 * kcal[index]) / all}%` }} />)}
      </div>
      <dl className="grid grid-cols-3 gap-2 text-center">
        {PARTS.map(({ key, label, bar }, index) => (
          <div key={key}>
            <dt className="flex items-center justify-center gap-1.5 text-xs text-on-surface-variant"><span aria-hidden className={`w-2 h-2 rounded-full ${bar}`} /> {label}</dt>
            <dd className="font-headline text-sm font-bold mt-0.5">
              {targets ? `${Math.round(totals[key])} / ${targets[key]} g` : `${Math.round(totals[key])} g`}
              <span className="block font-body text-[11px] font-normal text-outline">{all > 0 ? `${Math.round((100 * kcal[index]) / all)}% of kcal` : 'Nothing logged'}</span>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
};
