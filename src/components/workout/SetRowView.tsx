import React from 'react';
import type { SetRow } from '../../lib/setRows';
import { fromKg, inputDecimals, type WeightUnit } from '../../lib/units';
import { isPr } from '../../lib/workoutStats';
import { WeightInput } from '../form';
import { Icon } from '../ui';

export const SET_GRID = 'grid grid-cols-[2rem_minmax(0,1fr)_4.25rem_2.75rem_2.25rem_2.25rem_1.25rem] gap-1.5 items-center';

export interface SetEdit {
  weight_kg?: number | null;
  reps?: number | null;
  rir?: number | null;
  is_warmup?: boolean;
}

interface SetRowViewProps {
  row: SetRow;
  unit: WeightUnit;
  saving: boolean;
  /** Why the last attempt failed. */
  problem?: string;
  onEdit: (changes: SetEdit) => void;
  onTick: () => void;
  onUntick: () => void;
  onRemove: () => void;
}

const inputBox =
  'w-full min-w-0 h-9 rounded-lg bg-surface-container-lowest border border-surface-container-high focus:border-primary-container text-center font-headline text-sm font-bold text-on-surface outline-none tabular-nums read-only:opacity-70';

/** The tick shows what the database has confirmed: a spinner while saving, a check mark only when saved. */
export const SetRowView: React.FC<SetRowViewProps> = ({ row, unit, saving, problem, onEdit, onTick, onUntick, onRemove }) => {
  const saved = row.logged !== null;
  const locked = saved || saving;
  const name = row.is_warmup ? 'Warm-up set' : `Set ${row.label}`;
  const wholeNumber = (text: string) => (text === '' ? null : Number(text));
  return (
    <li className="space-y-1">
      <div className={`${SET_GRID} px-1.5 py-1.5 rounded-xl border ${
        saved ? 'bg-surface-container border-secondary/40' : 'bg-surface-container/40 border-surface-container-high'
      }`}>
        <button type="button" aria-pressed={row.is_warmup} aria-label={`${name}. Warm-up`} title="Switch warm-up on or off"
          disabled={locked} onClick={() => onEdit({ is_warmup: !row.is_warmup })}
          className={`w-8 h-8 rounded-lg font-headline text-xs font-bold cursor-pointer disabled:cursor-default ${
            row.is_warmup ? 'bg-tertiary/20 text-tertiary' : 'bg-surface-container-highest text-on-surface'
          }`}>
          {row.label}
        </button>
        <span className="text-[11px] text-outline tabular-nums text-center truncate">
          {row.last ? `${fromKg(row.last.weight_kg, unit, inputDecimals(unit))}×${row.last.reps}` : '—'}
        </span>
        <WeightInput aria-label={`${name} weight in ${unit}`} unit={unit} valueKg={row.weight_kg} readOnly={locked}
          onChangeKg={(weight_kg) => onEdit({ weight_kg })} className={inputBox} />
        <input aria-label={`${name} reps`} inputMode="numeric" autoComplete="off" readOnly={locked} value={row.reps ?? ''}
          onChange={(event) => /^\d{0,3}$/.test(event.target.value) && onEdit({ reps: wholeNumber(event.target.value) })}
          className={inputBox} />
        <input aria-label={`${name} reps in reserve`} inputMode="numeric" autoComplete="off" readOnly={locked} value={row.rir ?? ''}
          onChange={(event) => /^\d{0,2}$/.test(event.target.value) && onEdit({ rir: wholeNumber(event.target.value) })}
          className={`${inputBox} text-primary`} />
        <button type="button" role="checkbox" aria-checked={saved} aria-busy={saving} aria-label={`${name} done`}
          disabled={saving} onClick={saved ? onUntick : onTick}
          className={`w-9 h-9 rounded-lg flex items-center justify-center cursor-pointer transition-colors ${
            saved ? 'bg-secondary text-surface' : 'bg-surface-container-highest text-outline hover:text-on-surface'
          }`}>
          {saving
            ? <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
            : <Icon name="check" />}
        </button>
        {locked ? (
          row.logged && isPr(row.logged) ? <Icon name="star" filled className="text-[16px] text-primary-container" /> : <span />
        ) : (
          <button type="button" aria-label={`Remove ${name}`} onClick={onRemove}
            className="h-9 flex items-center justify-center text-outline hover:text-on-surface cursor-pointer">
            <Icon name="close" className="text-[16px]" />
          </button>
        )}
      </div>
      {problem && <p role="alert" className="px-2 text-xs text-red-300">{problem}</p>}
    </li>
  );
};
