import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import React, { useState } from 'react';
import { Controller, FormProvider, useForm } from 'react-hook-form';
import { Navigate } from 'react-router-dom';
import { Choice, Field, inputClass, Notice, WeightInput, WithSuffix } from '../components/form';
import { FullScreenMessage, primaryButton } from '../components/FullScreenMessage';
import { ProfileFields, UNIT_OPTIONS } from '../components/ProfileFields';
import { useAuth } from '../context/AuthContext';
import { useProfile, useUpdateProfile, type UserProfile } from '../hooks/useProfile';
import { localDateISO } from '../lib/dates';
import { errorMessage } from '../lib/errors';
import { GOALS, onboardingSchema, PACE_LIMITS, type OnboardingForm } from '../lib/profileSchema';
import { supabase } from '../lib/supabase';
import { fromKg } from '../lib/units';

/** Loads what is already known, so accounts with older data only confirm it. */
export const OnboardingPage: React.FC = () => {
  const { user } = useAuth();
  const { profile, isPending, isError, refetch } = useProfile();
  const latestWeight = useQuery({
    queryKey: ['latest-weight', user?.id],
    enabled: user !== null,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('weight_entries')
        .select('weight_kg')
        .eq('user_id', user!.id)
        .order('measured_on', { ascending: false })
        .limit(1)
        .maybeSingle<{ weight_kg: number }>();
      if (error) throw error;
      return data?.weight_kg ?? null;
    },
  });

  if (profile?.onboarded_at) return <Navigate to="/today" replace />;
  if (isPending || latestWeight.isPending) return <FullScreenMessage title="Loading your profile…" spinner />;
  if ((isError && !profile) || latestWeight.isError) {
    return (
      <FullScreenMessage title="We couldn't load your profile.">
        <button onClick={() => { void refetch(); void latestWeight.refetch(); }} className={primaryButton}>
          Try again
        </button>
      </FullScreenMessage>
    );
  }
  return <Wizard profile={profile} latestWeightKg={latestWeight.data} />;
};

const ABOUT_YOU = [
  'name', 'sex', 'date_of_birth', 'height_cm', 'activity_level', 'unit_pref', 'current_weight_kg', 'goal_weight_kg',
] as const;

const Wizard: React.FC<{ profile: UserProfile | null; latestWeightKg: number | null }> = ({ profile, latestWeightKg }) => {
  const { user, signOut } = useAuth();
  const updateProfile = useUpdateProfile();
  const [step, setStep] = useState<1 | 2>(1);
  const [error, setError] = useState<string | null>(null);

  const form = useForm<OnboardingForm>({
    resolver: zodResolver(onboardingSchema),
    defaultValues: {
      name: profile?.name ?? '',
      sex: profile?.sex ?? undefined,
      date_of_birth: profile?.date_of_birth ?? '',
      height_cm: profile?.height_cm ?? undefined,
      activity_level: profile?.activity_level ?? 'moderate',
      unit_pref: profile?.unit_pref ?? 'kg',
      current_weight_kg: latestWeightKg ?? undefined,
      goal_weight_kg: profile?.goal_weight_kg ?? undefined,
      goal: profile?.goal ?? undefined,
      pace_kg_per_week: profile?.pace_kg_per_week ?? 0,
    },
  });
  const { control, watch, setValue, trigger, handleSubmit, formState: { errors, isSubmitting } } = form;
  const unit = watch('unit_pref');
  const goal = watch('goal');
  const paceLimits = goal && PACE_LIMITS[goal];

  const finish = handleSubmit(async ({ current_weight_kg, ...answers }) => {
    setError(null);
    try {
      // The weigh-in goes first. onboarded_at goes last, so a failure halfway can be retried.
      const { error: weightError } = await supabase.from('weight_entries').upsert(
        { user_id: user!.id, measured_on: localDateISO(), weight_kg: current_weight_kg },
        { onConflict: 'user_id,measured_on' }
      );
      if (weightError) throw weightError;
      await updateProfile.mutateAsync({ ...answers, onboarded_at: new Date().toISOString() });
      // The page sees onboarded_at and moves on to Today.
    } catch (failure) {
      setError(errorMessage(failure));
    }
  });

  const next = async () => {
    if (await trigger(ABOUT_YOU, { shouldFocus: true })) {
      setStep(2);
      window.scrollTo(0, 0);
    }
  };

  return (
    <div className="min-h-screen bg-[#131315] text-[#e5e1e4] px-4 py-8">
      <div className="max-w-lg mx-auto space-y-6">
        <header className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-['Space_Grotesk'] text-[11px] uppercase tracking-widest text-[#f97316] font-bold">
              Step {step} of 2
            </span>
            <button type="button" onClick={() => void signOut()} className="text-xs text-[#a78b7d] hover:text-[#e5e1e4] cursor-pointer">
              Log out
            </button>
          </div>
          <div aria-hidden className="grid grid-cols-2 gap-2">
            <span className="h-1 rounded-full bg-[#f97316]" />
            <span className={`h-1 rounded-full ${step === 2 ? 'bg-[#f97316]' : 'bg-[#353437]'}`} />
          </div>
          <h1 className="font-['Space_Grotesk'] text-2xl font-bold">{step === 1 ? 'About you' : 'Your goal'}</h1>
          <p className="text-sm text-[#a78b7d]">
            {step === 1
              ? 'Your targets are calculated from these answers. You can change them later in Settings.'
              : 'Choose what you are working towards and how fast.'}
          </p>
        </header>

        <FormProvider {...form}>
          <form
            noValidate
            onSubmit={(event) => {
              if (step === 2) return void finish(event);
              event.preventDefault();
              void next();
            }}
            className="bg-[#1c1b1d] border border-[#2a2a2c] rounded-2xl p-5 space-y-5"
          >
            {step === 1 ? (
              <>
                <Controller
                  control={control}
                  name="unit_pref"
                  render={({ field }) => (
                    <Choice label="Weight unit" options={UNIT_OPTIONS} value={field.value} onChange={field.onChange} />
                  )}
                />
                <ProfileFields unit={unit}>
                  <Field label="Current weight" error={errors.current_weight_kg?.message} hint="Saved as today's weigh-in.">
                    {(props) => (
                      <Controller
                        control={control}
                        name="current_weight_kg"
                        render={({ field }) => (
                          <WithSuffix suffix={unit}>
                            <WeightInput {...props} className={inputClass} unit={unit} valueKg={field.value}
                              onChangeKg={(kg) => field.onChange(kg ?? undefined)} />
                          </WithSuffix>
                        )}
                      />
                    )}
                  </Field>
                </ProfileFields>
                <button type="submit" className={`${primaryButton} w-full`}>Next</button>
              </>
            ) : (
              <>
                <Controller
                  control={control}
                  name="goal"
                  render={({ field }) => (
                    <Choice
                      label="Goal"
                      options={GOALS}
                      value={field.value}
                      error={errors.goal?.message}
                      onChange={(value) => {
                        field.onChange(value);
                        setValue('pace_kg_per_week', PACE_LIMITS[value]?.initial ?? 0, { shouldValidate: true });
                      }}
                    />
                  )}
                />
                {paceLimits && (
                  <Field label="Pace" error={errors.pace_kg_per_week?.message}>
                    {(props) => (
                      <Controller
                        control={control}
                        name="pace_kg_per_week"
                        render={({ field }) => {
                          const pace = `${fromKg(field.value, unit, 2)} ${unit} per week`;
                          return (
                            <div className="space-y-1">
                              <input {...props} type="range" min={paceLimits.min} max={paceLimits.max} step={0.05}
                                value={field.value} aria-valuetext={pace} className="w-full accent-[#f97316]"
                                onChange={(event) => field.onChange(Number(event.target.value))} />
                              <p className="font-['Space_Grotesk'] text-sm font-bold text-[#ffb690]">{pace}</p>
                            </div>
                          );
                        }}
                      />
                    )}
                  </Field>
                )}
                <p className="text-xs text-[#a78b7d]">
                  Calorie and macro targets based on this goal are coming in a later update.
                </p>
                {error && <Notice kind="error">{error}</Notice>}
                <div className="flex gap-3">
                  <button type="button" disabled={isSubmitting} onClick={() => setStep(1)}
                    className="px-6 py-3 rounded-full border border-[#353437] text-xs font-bold uppercase tracking-wider cursor-pointer disabled:opacity-50">
                    Back
                  </button>
                  <button type="submit" disabled={isSubmitting} className={`${primaryButton} flex-1 disabled:opacity-60`}>
                    {isSubmitting ? 'Saving…' : 'Finish'}
                  </button>
                </div>
              </>
            )}
          </form>
        </FormProvider>
      </div>
    </div>
  );
};
