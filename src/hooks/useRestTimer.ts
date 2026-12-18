import { useCallback, useEffect, useState } from 'react';
import { extendRest, restSecondsLeft, startRest, type Rest } from '../lib/rest';
import { readStored, writeStored } from '../lib/storage';

const storageKey = (workoutId: string) => `liftiq:rest:${workoutId}`;

export const clearRestTimer = (workoutId: string) => writeStored(storageKey(workoutId), null);

function load(key: string): Rest | null {
  const rest = readStored<Rest>(key);
  return rest && rest.targetEndTime > Date.now() ? rest : null;
}

/** The rest countdown. Survives a refresh and is recomputed when the tab becomes visible again. */
export function useRestTimer(workoutId: string) {
  const key = storageKey(workoutId);
  const [rest, setRest] = useState<Rest | null>(() => load(key));
  const [finished, setFinished] = useState(false);
  const [now, setNow] = useState(Date.now);

  useEffect(() => writeStored(key, rest), [key, rest]);

  useEffect(() => {
    if (!rest) return;
    const check = () => {
      const time = Date.now();
      setNow(time);
      if (time < rest.targetEndTime) return;
      navigator.vibrate?.([200, 100, 200]);
      setRest(null);
      setFinished(true);
    };
    check();
    const timer = setInterval(check, 250);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [rest]);

  useEffect(() => {
    if (!finished) return;
    const timer = setTimeout(() => setFinished(false), 6000);
    return () => clearTimeout(timer);
  }, [finished]);

  const start = useCallback((seconds: number) => {
    const time = Date.now();
    setNow(time);
    setFinished(false);
    setRest(seconds > 0 ? startRest(seconds, time) : null);
  }, []);

  return {
    rest,
    secondsLeft: rest ? restSecondsLeft(rest, now) : 0,
    /** True for a few seconds after the countdown reached zero. */
    finished,
    start,
    extend: (seconds: number) => setRest((prev) => prev && extendRest(prev, seconds)),
    skip: () => setRest(null),
  };
}
