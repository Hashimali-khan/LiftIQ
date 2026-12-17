import { zodResolver } from '@hookform/resolvers/zod';
import React, { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useUpdateProfile, type UserProfile } from '../../hooks/useProfile';
import { errorMessage } from '../../lib/errors';
import { preferencesSchema, type PreferencesForm } from '../../lib/profileSchema';
import { Choice, Field, inputClass, Notice, WeightInput, WithSuffix } from '../form';
import { UNIT_OPTIONS } from '../ProfileFields';
import { SaveButton, Section } from './Section';

export const PreferencesSection: React.FC<{ profile: UserProfile }> = ({ profile }) => {
  const unit = profile.unit_pref ?? 'kg';
  const unitUpdate = useUpdateProfile();
  const updateProfile = useUpdateProfile();
  const [result, setResult] = useState<{ kind: 'error' | 'success'; text: string } | null>(null);
  const { register, control, handleSubmit, formState: { errors, isSubmitting } } = useForm<PreferencesForm>({
    resolver: zodResolver(preferencesSchema),
    defaultValues: {
      rest_seconds_default: profile.rest_seconds_default,
      plate_step_kg: profile.plate_step_kg,
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    setResult(null);
    try {
      await updateProfile.mutateAsync(values);
      setResult({ kind: 'success', text: 'Workout defaults saved.' });
    } catch (failure) {
      setResult({ kind: 'error', text: errorMessage(failure) });
    }
  });

  return (
    <Section title="Preferences">
      <Choice
        label="Weight unit"
        options={UNIT_OPTIONS}
        value={unitUpdate.isPending ? unitUpdate.variables.unit_pref ?? unit : unit}
        disabled={unitUpdate.isPending}
        onChange={(unit_pref) => unitUpdate.mutate({ unit_pref })}
      />
      {unitUpdate.isError && <Notice kind="error">{errorMessage(unitUpdate.error)}</Notice>}
      <form noValidate onSubmit={onSubmit} className="space-y-5">
        <Field label="Rest timer" error={errors.rest_seconds_default?.message} hint="Starts after each finished set. 0 turns it off.">
          {(props) => (
            <WithSuffix suffix="seconds">
              <input {...props} {...register('rest_seconds_default', { valueAsNumber: true })}
                type="number" min={0} max={900} step={15} inputMode="numeric" className={`${inputClass} pr-20`} />
            </WithSuffix>
          )}
        </Field>
        <Field label="Plate step" error={errors.plate_step_kg?.message} hint="The smallest jump you can load. Used for weight suggestions.">
          {(props) => (
            <Controller
              control={control}
              name="plate_step_kg"
              render={({ field }) => (
                <WithSuffix suffix={unit}>
                  <WeightInput {...props} className={inputClass} unit={unit} valueKg={field.value}
                    onChangeKg={(kg) => field.onChange(kg ?? undefined)} />
                </WithSuffix>
              )}
            />
          )}
        </Field>
        {result && <Notice kind={result.kind}>{result.text}</Notice>}
        <SaveButton busy={isSubmitting} label="Save workout defaults" />
      </form>
    </Section>
  );
};
