import { describe, expect, it } from 'vitest';
import { weighInProblem, weightFeedback } from './weight';

describe('weighInProblem', () => {
  const problem = (day: string, kg: number | null) => weighInProblem(day, kg, '2026-12-18', 'kg');
  it('accepts 20 to 400 kg, today or earlier', () => {
    expect(problem('2026-12-18', 20)).toBeNull();
    expect(problem('2025-01-01', 400)).toBeNull();
  });
  it('rejects everything else', () => {
    expect(problem('2026-12-18', 19.99)).toContain('20 kg');
    expect(problem('2026-12-18', 400.01)).toContain('400 kg');
    expect(problem('2026-12-18', null)).toContain('between');
    expect(problem('2026-12-19', 80)).toContain('future');
    expect(problem('', 80)).toContain('date');
  });
});

describe('weightFeedback', () => {
  const latest = { measured_on: '2026-12-18', weight_kg: 80 };
  const at = (kg_per_week: number) => ({ latest, rate: { kg_per_week, start: '2026-11-20', end: '2026-12-18' } });
  it('asks for data before it says anything', () => {
    expect(weightFeedback({ latest: null, rate: null }, 'fat_loss', 0.5, 'kg')).toContain('first weigh-in');
    expect(weightFeedback({ latest, rate: null }, 'fat_loss', 0.5, 'kg')).toContain('7 days apart');
  });
  it('compares the rate with the plan', () => {
    const loss = (rate: number) => weightFeedback(at(rate), 'fat_loss', 0.5, 'kg');
    expect(loss(-0.45)).toContain('down by about 0.45 kg per week');
    expect(loss(-0.45)).toContain('close to your planned 0.5 kg per week');
    expect(loss(-0.2)).toContain('slower');
    expect(loss(-0.9)).toContain('faster');
    expect(loss(0.3)).toContain('Your goal is to lose weight');
    expect(loss(0.02)).toContain('stayed about the same');
    expect(weightFeedback(at(0.24), 'muscle_gain', 0.25, 'kg')).toContain('close to');
  });
  it('uses the chosen unit, and judges nothing without a pace', () => {
    expect(weightFeedback(at(-0.45), null, null, 'lb')).toMatch(/^Your 7-day average went down by about 0\.99 lb per week .*\.$/);
    expect(weightFeedback(at(0.02), 'maintain', 0, 'kg')).toContain('matches your goal');
  });
});
