import { zodResolver } from '@hookform/resolvers/zod';
import React, { useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { useUpdateProfile, type UserProfile } from '../../hooks/useProfile';
import { errorMessage } from '../../lib/errors';
import { profileSchema, type ProfileForm } from '../../lib/profileSchema';
import { Notice } from '../form';
import { ProfileFields } from '../ProfileFields';
import { SaveButton, Section } from './Section';

export const ProfileSection: React.FC<{ profile: UserProfile }> = ({ profile }) => {
  const updateProfile = useUpdateProfile();
  const [result, setResult] = useState<{ kind: 'error' | 'success'; text: string } | null>(null);
  const form = useForm<ProfileForm>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      name: profile.name,
      sex: profile.sex ?? undefined,
      date_of_birth: profile.date_of_birth ?? '',
      height_cm: profile.height_cm ?? undefined,
      activity_level: profile.activity_level ?? 'moderate',
      goal_weight_kg: profile.goal_weight_kg ?? undefined,
    },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    setResult(null);
    try {
      await updateProfile.mutateAsync(values);
      setResult({ kind: 'success', text: 'Profile saved.' });
    } catch (failure) {
      setResult({ kind: 'error', text: errorMessage(failure) });
    }
  });

  return (
    <Section title="Profile">
      <FormProvider {...form}>
        <form noValidate onSubmit={onSubmit} className="space-y-5">
          <ProfileFields unit={profile.unit_pref ?? 'kg'} />
          {result && <Notice kind={result.kind}>{result.text}</Notice>}
          <SaveButton busy={form.formState.isSubmitting} label="Save profile" />
        </form>
      </FormProvider>
    </Section>
  );
};
