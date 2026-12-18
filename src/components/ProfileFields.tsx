import React from 'react';
import { Controller, useFormContext } from 'react-hook-form';
import { yearsAgoISO } from '../lib/dates';
import { ACTIVITY_LEVELS, MIN_AGE, type ProfileForm } from '../lib/profileSchema';
import type { WeightUnit } from '../lib/units';
import { Choice, Field, HeightInput, inputClass, WeightInput, WithSuffix } from './form';

const SEXES = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
] as const;

interface ProfileFieldsProps {
  unit: WeightUnit;
  /** Extra fields placed before the goal weight. */
  children?: React.ReactNode;
}

/** The profile questions shared by onboarding and settings. Needs a FormProvider around it. */
export const ProfileFields: React.FC<ProfileFieldsProps> = ({ unit, children }) => {
  const { register, control, formState: { errors } } = useFormContext<ProfileForm>();
  return (
    <>
      <Field label="Name" error={errors.name?.message}>
        {(props) => <input {...props} {...register('name')} autoComplete="name" className={inputClass} />}
      </Field>
      <Controller
        control={control}
        name="sex"
        render={({ field }) => (
          <Choice label="Sex" options={SEXES} value={field.value} onChange={field.onChange} error={errors.sex?.message} />
        )}
      />
      <Field label="Date of birth" error={errors.date_of_birth?.message}>
        {(props) => (
          <input {...props} {...register('date_of_birth')} type="date" autoComplete="bday" max={yearsAgoISO(MIN_AGE)} className={inputClass} />
        )}
      </Field>
      <Field label="Height" error={errors.height_cm?.message}>
        {(props) => (
          <Controller
            control={control}
            name="height_cm"
            render={({ field }) => (
              <HeightInput {...props} valueCm={field.value} onChangeCm={field.onChange} imperial={unit === 'lb'} />
            )}
          />
        )}
      </Field>
      <Field label="Activity level" error={errors.activity_level?.message}>
        {(props) => (
          <select {...props} {...register('activity_level')} className={inputClass}>
            {ACTIVITY_LEVELS.map(({ value, label, hint }) => (
              <option key={value} value={value}>{label}: {hint}</option>
            ))}
          </select>
        )}
      </Field>
      {children}
      <Field label="Goal weight" error={errors.goal_weight_kg?.message}>
        {(props) => (
          <Controller
            control={control}
            name="goal_weight_kg"
            render={({ field }) => (
              <WithSuffix suffix={unit}>
                <WeightInput {...props} className={inputClass} unit={unit} valueKg={field.value}
                  onChangeKg={(kg) => field.onChange(kg ?? undefined)} />
              </WithSuffix>
            )}
          />
        )}
      </Field>
    </>
  );
};

export const UNIT_OPTIONS = [
  { value: 'kg', label: 'Kilograms (kg)' },
  { value: 'lb', label: 'Pounds (lb)' },
] as const;
