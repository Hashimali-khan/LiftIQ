import React from 'react';
import { formatDay, fromLocalISO, isLocalISO } from '../../lib/dates';
import { daysAround } from '../../lib/nutrition';
import { inputClass } from '../form';

interface DayRibbonProps {
  day: string;
  today: string;
  onChange: (day: string) => void;
}

export const DayRibbon: React.FC<DayRibbonProps> = ({ day, today, onChange }) => (
  <section className="space-y-2">
    <div className="flex items-center justify-between gap-3">
      <h1 className="font-headline text-xl font-bold">{day === today ? "Today's fuel" : formatDay(day)}</h1>
      <input type="date" aria-label="Choose a day" value={day} max={today} className={`${inputClass} !w-auto !py-1.5`}
        onChange={(event) => {
          // Empty or half-typed dates are ignored.
          const next = event.target.value;
          if (isLocalISO(next) && next <= today) onChange(next);
        }} />
    </div>
    <div className="grid grid-cols-7 gap-1.5">
      {daysAround(day, today).map((date) => {
        const local = fromLocalISO(date);
        const active = date === day;
        return (
          <button key={date} type="button" aria-pressed={active} aria-label={formatDay(date)} onClick={() => onChange(date)}
            className={`flex flex-col items-center py-2 rounded-xl border transition-colors cursor-pointer ${
              active
                ? 'bg-surface-container-high border-primary-container/60 text-primary-container shadow-[0_0_20px_rgba(249,115,22,0.3)]'
                : 'bg-surface-container-low border-transparent text-on-surface-variant/70 hover:bg-surface-container'
            }`}>
            <span className="font-headline text-[10px] uppercase tracking-wider">
              {date === today ? 'Today' : local.toLocaleDateString(undefined, { weekday: 'short' })}
            </span>
            <span className="font-headline text-lg font-bold text-on-surface tabular-nums">{local.getDate()}</span>
          </button>
        );
      })}
    </div>
  </section>
);
