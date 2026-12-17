/** A rest period is an end time, not a counter, so it stays right while the phone sleeps. */
export interface Rest {
  targetEndTime: number;
  totalSeconds: number;
}

export const startRest = (seconds: number, now: number): Rest => ({
  targetEndTime: now + seconds * 1000,
  totalSeconds: seconds,
});

export const extendRest = (rest: Rest, seconds: number): Rest => ({
  targetEndTime: rest.targetEndTime + seconds * 1000,
  totalSeconds: rest.totalSeconds + seconds,
});

export const restSecondsLeft = (rest: Rest, now: number): number =>
  Math.max(0, Math.ceil((rest.targetEndTime - now) / 1000));
