import React from 'react';
import type { useRestTimer } from '../../hooks/useRestTimer';
import { formatClock } from '../../lib/dates';
import { plainButton } from '../ui';

const RADIUS = 14;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export const RestBar: React.FC<{ timer: ReturnType<typeof useRestTimer> }> = ({ timer }) => {
  const { rest, secondsLeft, finished, extend, skip } = timer;
  if (!rest && !finished) return null;
  return (
    <div className="fixed bottom-4 inset-x-0 z-40 flex justify-center px-4 pointer-events-none">
      <div className="pointer-events-auto flex items-center justify-between w-full max-w-md bg-surface-container-high/95 backdrop-blur-xl rounded-full p-2 pl-4 border border-surface-container-highest shadow-2xl">
        {rest ? (
          <>
            <div className="flex items-center gap-3">
              <svg aria-hidden className="w-8 h-8 -rotate-90" viewBox="0 0 36 36">
                <circle className="stroke-surface-container-highest" cx="18" cy="18" r={RADIUS} fill="none" strokeWidth="3" />
                <circle className="stroke-secondary" cx="18" cy="18" r={RADIUS} fill="none" strokeWidth="3" strokeLinecap="round"
                  strokeDasharray={CIRCUMFERENCE} strokeDashoffset={CIRCUMFERENCE * (1 - secondsLeft / rest.totalSeconds)} />
              </svg>
              <div role="timer" aria-label="Rest">
                <span className="block text-[10px] font-headline text-outline uppercase tracking-wider">Rest</span>
                <span className="block font-headline text-base font-bold text-secondary leading-none tabular-nums">{formatClock(secondsLeft)}</span>
              </div>
            </div>
            <div className="flex gap-1.5">
              <button type="button" onClick={() => extend(30)} className={plainButton}>+30 s</button>
              <button type="button" onClick={skip} className={plainButton}>Skip</button>
            </div>
          </>
        ) : (
          <p role="status" className="py-2 font-headline text-sm font-bold text-secondary">Rest is over. Next set!</p>
        )}
      </div>
    </div>
  );
};
