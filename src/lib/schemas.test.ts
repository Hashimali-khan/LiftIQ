import { describe, expect, it } from 'vitest';
import { changePasswordSchema, signInSchema, signUpSchema } from './authSchemas';
import { yearsAgoISO } from './dates';
import { onboardingSchema, profileSchema } from './profileSchema';

const profile = {
  name: 'Ana',
  sex: 'female',
  date_of_birth: '2000-05-01',
  height_cm: 170,
  activity_level: 'moderate',
  goal_weight_kg: 60,
};
const onboarding = { ...profile, unit_pref: 'kg', current_weight_kg: 65, goal: 'fat_loss', pace_kg_per_week: 0.5 };
const ok = (schema: { safeParse: (v: unknown) => { success: boolean } }, value: unknown) =>
  schema.safeParse(value).success;

describe('passwords', () => {
  const account = { name: 'Ana', email: 'ana@example.test' };
  it('needs 8 characters for a new account but not for signing in', () => {
    expect(ok(signUpSchema, { ...account, password: '1234567' })).toBe(false);
    expect(ok(signUpSchema, { ...account, password: '12345678' })).toBe(true);
    expect(ok(signInSchema, { ...account, name: '', password: '123456' })).toBe(true);
  });
  it('must match the confirmation', () => {
    expect(ok(changePasswordSchema, { current: 'x', password: '12345678', confirm: '12345679' })).toBe(false);
  });
});

describe('profile', () => {
  it('accepts a complete profile and rejects missing answers', () => {
    expect(ok(profileSchema, profile)).toBe(true);
    for (const key of Object.keys(profile)) expect(ok(profileSchema, { ...profile, [key]: undefined })).toBe(false);
  });
  it('checks age on the exact birthday', () => {
    expect(ok(profileSchema, { ...profile, date_of_birth: yearsAgoISO(13) })).toBe(true);
    expect(ok(profileSchema, { ...profile, date_of_birth: yearsAgoISO(12) })).toBe(false);
  });
});

describe('pace', () => {
  it('stays in the safe range of the goal', () => {
    expect(ok(onboardingSchema, onboarding)).toBe(true);
    expect(ok(onboardingSchema, { ...onboarding, pace_kg_per_week: 1.1 })).toBe(false);
    expect(ok(onboardingSchema, { ...onboarding, goal: 'muscle_gain', pace_kg_per_week: 0.6 })).toBe(false);
  });
  it('is zero when the goal has no pace', () => {
    expect(ok(onboardingSchema, { ...onboarding, goal: 'maintain', pace_kg_per_week: 0 })).toBe(true);
    expect(ok(onboardingSchema, { ...onboarding, goal: 'maintain', pace_kg_per_week: 0.5 })).toBe(false);
  });
});
