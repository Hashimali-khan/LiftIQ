import type { ChatMessage, Lift, PlateauAlert, Suggestion } from '../types/coach';
import { formatShortDay } from './dates';
import { formatWeight, formatWeightChange, inputDecimals, type WeightUnit } from './units';

export const CHAT_HISTORY = 10; // same limit as the server
export const MAX_MESSAGE = 2000;

/** '82.5 kg × 8' */
export const formatTarget = ({ weight_kg, reps }: Pick<Suggestion, 'weight_kg' | 'reps'>, unit: WeightUnit) =>
  `${formatWeight(weight_kg, unit, inputDecimals(unit))} × ${reps}`;

/** 'Last top set 85 kg × 6 · e1RM 102 kg' */
export function liftText(lift: Lift, unit: WeightUnit): string {
  const top = `Last top set ${formatTarget({ weight_kg: lift.top_weight_kg, reps: lift.top_reps }, unit)}`;
  return lift.best_e1rm_kg === null ? top : `${top} · e1RM ${formatWeight(lift.best_e1rm_kg, unit)}`;
}

export const plateauTitle = (alert: PlateauAlert) =>
  alert.kind === 'weight' ? 'Your weight has stalled' : `${alert.lift.exercise_name} has stalled`;

export function plateauText(alert: PlateauAlert, unit: WeightUnit): string {
  const since = formatShortDay(alert.start);
  return alert.kind === 'weight'
    ? `Your 7-day average changed by ${formatWeightChange(alert.change_kg, unit, 2)} since ${since}, and your goal is to ${
      alert.goal === 'fat_loss' ? 'lose' : 'gain'} weight.`
    : `Your estimated 1RM has not risen by 1% in ${alert.sessions} workouts since ${since}. It was ${
      formatWeight(alert.start_e1rm_kg, unit)} then, and the best since is ${formatWeight(alert.best_e1rm_kg, unit)}.`;
}

/** The last messages in the shape the server accepts. */
export const chatHistory = (messages: ChatMessage[]) =>
  messages.slice(-CHAT_HISTORY).map((message) => ({
    role: message.role,
    content: [message.content, ...(message.role === 'assistant' ? message.recommendations : [])].join('\n').slice(0, MAX_MESSAGE),
  }));
