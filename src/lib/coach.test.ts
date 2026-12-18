import { describe, expect, it } from 'vitest';
import type { ChatMessage, Lift, PlateauAlert } from '../types/coach';
import { chatHistory, formatTarget, liftText, plateauText } from './coach';

const lift: Lift = {
  exercise_id: '1', exercise_name: 'Bench press', date: '2026-12-14', top_weight_kg: 85, top_reps: 6,
  working_sets: 3, best_e1rm_kg: 102, history: [],
};

describe('coach texts', () => {
  it('shows targets in the unit of the user, with plates of 1.25 kg', () => {
    expect(formatTarget({ weight_kg: 81.25, reps: 8 }, 'kg')).toBe('81.25 kg × 8');
    expect(formatTarget({ weight_kg: 100, reps: 8 }, 'lb')).toBe('220.5 lb × 8');
  });

  it('leaves the e1RM out when there is none', () => {
    expect(liftText(lift, 'kg')).toBe('Last top set 85 kg × 6 · e1RM 102 kg');
    expect(liftText({ ...lift, best_e1rm_kg: null }, 'kg')).toBe('Last top set 85 kg × 6');
  });

  it('describes a weight plateau with its real change', () => {
    const alert: PlateauAlert = {
      kind: 'weight', goal: 'fat_loss', start: '2026-11-25', end: '2026-12-16', start_ma_kg: 80, end_ma_kg: 80.1,
      change_kg: 0.1, advice: '', advice_source: 'rule',
    };
    expect(plateauText(alert, 'kg')).toContain('+0.1 kg');
    expect(plateauText(alert, 'kg')).toContain('lose weight');
  });
});

it('sends the last 10 messages within the size limit', () => {
  const messages: ChatMessage[] = Array.from({ length: 12 }, (_, i) => ({
    id: String(i), role: 'assistant', content: 'x'.repeat(1999), at: '', recommendations: ['tip'], lifts: [],
  }));
  const history = chatHistory([...messages, { id: 'u', role: 'user', content: 'hi', at: '' }]);
  expect(history).toHaveLength(10);
  expect(history[9]).toEqual({ role: 'user', content: 'hi' });
  expect(history[0].content).toHaveLength(2000);
});
