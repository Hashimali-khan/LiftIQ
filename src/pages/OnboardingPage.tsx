import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import React, { useState } from 'react';
import { Controller, FormProvider, useForm } from 'react-hook-form';
import { Navigate } from 'react-router-dom';
import { Choice, Field, inputClass, Notice, WeightInput, WithSuffix } from '../components/form';
import { FullScreenMessage, primaryButton } from '../components/FullScreenMessage';
import { GoalPicker } from '../components/nutrition/GoalPicker';
import { PlanCard } from '../components/nutrition/PlanCard';
import { ProfileFields, UNIT_OPTIONS } from '../components/ProfileFields';
import { useAuth } from '../context/AuthContext';
import { useGeneratePlan } from '../hooks/usePlan';
import { useProfile, useUpdateProfile, type UserProfile } from '../hooks/useProfile';
import { localDateISO } from '../lib/dates';
import { errorMessage } from '../lib/errors';
import { onboardingSchema, type OnboardingForm } from '../lib/profileSchema';
import { supabase } from '../lib/supabase';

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
  const finishProfile = useUpdateProfile();
  const generatePlan = useGeneratePlan();
  const [step, setStep] = useState<1 | 2>(1);
  const [saveError, setSaveError] = useState<string | null>(null);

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
  const [unit, goal, pace] = watch(['unit_pref', 'goal', 'pace_kg_per_week']);
  const plan = generatePlan.data;

  // The server calculates from saved data, so the answers are saved before the plan is made.
  const createPlan = handleSubmit(async ({ current_weight_kg, ...answers }) => {
    setSaveError(null);
    generatePlan.reset();
    try {
      const { error } = await supabase.from('weight_entries').upsert(
        { user_id: user!.id, measured_on: localDateISO(), weight_kg: current_weight_kg },
        { onConflict: 'user_id,measured_on' }
      );
      if (error) throw error;
      await updateProfile.mutateAsync(answers);
    } catch (failure) {
      setSaveError(errorMessage(failure));
      return;
    }
    try {
      await generatePlan.mutateAsync({ goal: answers.goal, pace_kg_per_week: answers.pace_kg_per_week });
      window.scrollTo(0, 0);
    } catch {
      // Shown from generatePlan.error, with a way to continue without a plan.
    }
  });

  // The page sees onboarded_at and moves on to Today.
  const finish = () => finishProfile.mutate({ onboarded_at: new Date().toISOString() });

  const next = async () => {
    if (await trigger(ABOUT_YOU, { shouldFocus: true })) {
      setStep(2);
      window.scrollTo(0, 0);
    }
  };

  const title = step === 1 ? 'About you' : plan ? 'Your plan' : 'Your goal';
  const intro = step === 1
    ? 'Your targets are calculated from these answers. You can change them later in Settings.'
    : plan
      ? 'These are your daily targets. You can change the goal at any time under Nutrition.'
      : 'Choose what you are working towards and how fast.';
  const busy = isSubmitting || finishProfile.isPending;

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
          <h1 className="font-['Space_Grotesk'] text-2xl font-bold">{title}</h1>
          <p className="text-sm text-[#a78b7d]">{intro}</p>
        </header>

        {finishProfile.isError && <Notice kind="error">{`Not finished. ${errorMessage(finishProfile.error)}`}</Notice>}

        {step === 2 && plan ? (
          <>
            <PlanCard plan={plan} unit={unit} />
            <div className="flex gap-3">
              <button type="button" disabled={busy} onClick={() => generatePlan.reset()} className={backButton}>Change goal</button>
              <button type="button" disabled={busy} onClick={finish} className={`${primaryButton} flex-1 disabled:opacity-60`}>
                {finishProfile.isPending ? 'Saving…' : 'Start using LiftIQ'}
              </button>
            </div>
          </>
        ) : (
          <FormProvider {...form}>
            <form
              noValidate
              onSubmit={(event) => {
                if (step === 2) return void createPlan(event);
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
                  <GoalPicker goal={goal} paceKg={pace} unit={unit} disabled={busy}
                    goalError={errors.goal?.message} paceError={errors.pace_kg_per_week?.message}
                    onChange={(nextGoal, nextPace) => {
                      setValue('goal', nextGoal, { shouldValidate: true });
                      setValue('pace_kg_per_week', nextPace, { shouldValidate: true });
                    }} />
                  {saveError && <Notice kind="error">{`Not saved. ${saveError}`}</Notice>}
                  {generatePlan.isError && (
                    <div className="space-y-2">
                      <Notice kind="error">
                        {`Your answers are saved, but the plan could not be created. ${errorMessage(generatePlan.error)}`}
                      </Notice>
                      <button type="button" disabled={busy} onClick={finish}
                        className="text-xs font-bold text-[#ffb690] underline cursor-pointer disabled:opacity-50">
                        Continue without a plan and create it later
                      </button>
                    </div>
                  )}
                  <div className="flex gap-3">
                    <button type="button" disabled={busy} onClick={() => setStep(1)} className={backButton}>Back</button>
                    <button type="submit" disabled={busy} className={`${primaryButton} flex-1 disabled:opacity-60`}>
                      {isSubmitting ? 'Creating your plan…' : 'Create my plan'}
                    </button>
                  </div>
                </>
              )}
            </form>
          </FormProvider>
        )}
      </div>
    </div>
  );
};

const backButton =
  'px-6 py-3 rounded-full border border-[#353437] text-xs font-bold uppercase tracking-wider cursor-pointer disabled:opacity-50';
