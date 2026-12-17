import React from 'react';
import type { Ring } from '../../lib/today';
import { cardClass } from '../ui';

const STYLES = [
  { radius: 42, stroke: 'text-primary-container', dot: 'bg-primary-container' },
  { radius: 34, stroke: 'text-secondary', dot: 'bg-secondary' },
  { radius: 26, stroke: 'text-tertiary', dot: 'bg-tertiary' },
];

interface RingsCardProps {
  /** Outer to inner. */
  rings: [label: string, ring: Ring][];
  centre: { label: string; value: string; unit: string };
}

export const RingsCard: React.FC<RingsCardProps> = ({ rings, centre }) => (
  <section aria-label="Your day" className={`${cardClass} p-5 shadow-xl`}>
    <h2 className="font-headline text-lg font-bold">Your day</h2>
    <div className="relative w-56 h-56 sm:w-64 sm:h-64 mx-auto my-3">
      <svg aria-hidden className="w-full h-full -rotate-90" viewBox="0 0 100 100" fill="none" strokeWidth="6" stroke="currentColor">
        {rings.map(([label, { percent }], index) => {
          const { radius, stroke } = STYLES[index];
          const length = 2 * Math.PI * radius;
          const shown = Math.min(100, percent ?? 0);
          return (
            <React.Fragment key={label}>
              <circle cx="50" cy="50" r={radius} opacity="0.35" className="text-surface-container-highest" />
              {/* A round cap would draw a dot at 0%. */}
              {shown > 0 && (
                <circle cx="50" cy="50" r={radius} strokeLinecap="round" strokeDasharray={length} strokeDashoffset={length * (1 - shown / 100)}
                  className={stroke} style={{ filter: 'drop-shadow(0 0 3px currentColor)' }} />
              )}
            </React.Fragment>
          );
        })}
      </svg>
      <p className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-headline text-[10px] text-outline uppercase tracking-widest font-semibold">{centre.label}</span>
        <span className="font-headline text-3xl sm:text-4xl font-bold tracking-tight mt-1">{centre.value}</span>
        <span className="font-headline text-[10px] text-on-surface-variant font-bold tracking-wider mt-1 uppercase">{centre.unit}</span>
      </p>
    </div>
    <dl className="grid grid-cols-3 gap-2 bg-surface-container-lowest border border-surface-container rounded-xl p-3 text-center">
      {rings.map(([label, { percent, detail }], index) => (
        <div key={label}>
          <dt className="flex items-center justify-center gap-1.5 text-xs text-on-surface-variant">
            <span aria-hidden className={`w-2 h-2 rounded-full ${STYLES[index].dot}`} /> {label}
          </dt>
          <dd className="font-headline text-lg font-bold mt-1">
            {percent === null ? '–' : `${percent}%`}
            <span className="block font-body text-[11px] font-normal text-outline leading-tight">{detail}</span>
          </dd>
        </div>
      ))}
    </dl>
  </section>
);
