import { expect, it } from 'vitest';
import { extendRest, restSecondsLeft, startRest } from './rest';

it('counts down to the end time, however long the tab slept', () => {
  const rest = startRest(90, 1_000_000);
  expect(restSecondsLeft(rest, 1_000_000)).toBe(90);
  expect(restSecondsLeft(rest, 1_089_500)).toBe(1);
  expect(restSecondsLeft(rest, 1_090_000)).toBe(0);
  expect(restSecondsLeft(rest, 9_000_000)).toBe(0);
  expect(restSecondsLeft(extendRest(rest, 30), 1_090_000)).toBe(30);
});
