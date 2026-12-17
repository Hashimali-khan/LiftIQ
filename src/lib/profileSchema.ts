import { z } from 'zod';
import { personName } from './authSchemas';
import { localDateISO, yearsAgoISO } from './dates';

// Mirrors the CHECK constraints on public.profiles (migrations 01 and 03).

export const ACTIVITY_LEVELS = [
  { value: 'sedentary', label: 'Sedentary', hint: 'Little or no exercise' },
  { value: 'light', label: 'Light', hint: 'Exercise 1–3 days a week' },
  { value: 'moderate', label: 'Moderate', hint: 'Exercise 3–5 days a week' },
  { value: 'very', label: 'Very active', hint: 'Exercise 6–7 days a week' },
  { value: 'extra', label: 'Extra active', hint: 'Hard daily training or a physical job' },
] as const;

export const GOALS = [
  { value: 'fat_loss', label: 'Fat loss', hint: 'Lose weight, keep muscle' },
  { value: 'muscle_gain', label: 'Muscle gain', hint: 'Gain weight slowly' },
  { value: 'maintain', label: 'Maintain', hint: 'Stay at this weight' },
  { value: 'recomp', label: 'Recomp', hint: 'Build muscle, lose fat' },
] as const;
export type Goal = (typeof GOALS)[number]['value'];

/** Safe weekly pace in kg. Goals that are not listed have no pace. */
export const PACE_LIMITS: Partial<Record<Goal, { min: number; max: number; initial: number }>> = {
  fat_loss: { min: 0.25, max: 1, initial: 0.5 },
  muscle_gain: { min: 0.1, max: 0.5, initial: 0.25 },
};

export const MIN_AGE = 13;

const weightKg = (empty: string) =>
  z.number({ error: empty }).min(20, 'Enter at least 20 kg (44.1 lb).').max(400, 'Enter at most 400 kg (881.8 lb).');

const profileShape = {
  name: personName,
  sex: z.enum(['male', 'female'], { error: 'Choose one. The calorie formula needs it.' }),
  date_of_birth: z
    .string()
    .min(1, 'Enter your date of birth.')
    .refine((value) => value <= localDateISO(), 'This date is in the future.')
    .refine((value) => value <= yearsAgoISO(MIN_AGE), `You must be at least ${MIN_AGE}.`)
    .refine((value) => value >= yearsAgoISO(100), 'Check the year.'),
  height_cm: z
    .number({ error: 'Enter your height.' })
    .min(100, 'Enter at least 100 cm (3′4″).')
    .max(250, 'Enter at most 250 cm (8′2″).'),
  activity_level: z.enum(['sedentary', 'light', 'moderate', 'very', 'extra'], { error: 'Choose an activity level.' }),
  goal_weight_kg: weightKg('Enter your goal weight.'),
};

export const profileSchema = z.object(profileShape);
export type ProfileForm = z.infer<typeof profileSchema>;

export const onboardingSchema = z
  .object({
    ...profileShape,
    unit_pref: z.enum(['kg', 'lb']),
    current_weight_kg: weightKg('Enter your current weight.'),
    goal: z.enum(['fat_loss', 'muscle_gain', 'maintain', 'recomp'], { error: 'Choose a goal.' }),
    pace_kg_per_week: z.number(),
  })
  .refine(
    ({ goal, pace_kg_per_week: pace }) => {
      const limits = PACE_LIMITS[goal];
      return limits ? pace >= limits.min && pace <= limits.max : pace === 0;
    },
    { path: ['pace_kg_per_week'], message: 'Choose a pace in the safe range.' }
  );
export type OnboardingForm = z.infer<typeof onboardingSchema>;

export const preferencesSchema = z.object({
  rest_seconds_default: z
    .number({ error: 'Enter a number of seconds.' })
    .int('Use whole seconds.')
    .min(0, 'Use 0 to 900 seconds.')
    .max(900, 'Use 0 to 900 seconds.'),
  plate_step_kg: z
    .number({ error: 'Enter a plate step.' })
    .min(0.25, 'Enter at least 0.25 kg (0.6 lb).')
    .max(25, 'Enter at most 25 kg (55.1 lb).'),
});
export type PreferencesForm = z.infer<typeof preferencesSchema>;
