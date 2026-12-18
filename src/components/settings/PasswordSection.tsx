import { zodResolver } from '@hookform/resolvers/zod';
import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useAuth } from '../../context/AuthContext';
import { changePasswordSchema, MIN_PASSWORD } from '../../lib/authSchemas';
import { errorMessage } from '../../lib/errors';
import { supabase } from '../../lib/supabase';
import { Field, inputClass, Notice } from '../form';
import { SaveButton, Section } from './Section';

const FIELDS = [
  { name: 'current', label: 'Current password', autoComplete: 'current-password' },
  { name: 'password', label: 'New password', autoComplete: 'new-password', hint: `At least ${MIN_PASSWORD} characters.` },
  { name: 'confirm', label: 'Repeat new password', autoComplete: 'new-password' },
] as const;

export const PasswordSection: React.FC = () => {
  const { user } = useAuth();
  const [result, setResult] = useState<{ kind: 'error' | 'success'; text: string } | null>(null);
  const { register, handleSubmit, reset, setError, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { current: '', password: '', confirm: '' },
  });

  const onSubmit = handleSubmit(async ({ current, password }) => {
    setResult(null);
    // Signing in again proves that the person at the keyboard knows the old password.
    const check = await supabase.auth.signInWithPassword({ email: user?.email ?? '', password: current });
    if (check.error) {
      if (/invalid login credentials/i.test(check.error.message)) {
        setError('current', { message: 'This is not your current password.' }, { shouldFocus: true });
      } else {
        setResult({ kind: 'error', text: errorMessage(check.error) });
      }
      return;
    }
    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      setResult({ kind: 'error', text: errorMessage(error) });
      return;
    }
    reset();
    setResult({ kind: 'success', text: 'Password changed.' });
  });

  return (
    <Section title="Change password">
      <form noValidate onSubmit={onSubmit} className="space-y-5">
        <input type="text" name="username" autoComplete="username" value={user?.email ?? ''} readOnly hidden />
        {FIELDS.map((field) => (
          <Field key={field.name} label={field.label} error={errors[field.name]?.message} hint={'hint' in field ? field.hint : undefined}>
            {(props) => (
              <input {...props} {...register(field.name)} type="password" autoComplete={field.autoComplete} className={inputClass} />
            )}
          </Field>
        ))}
        {result && <Notice kind={result.kind}>{result.text}</Notice>}
        <SaveButton busy={isSubmitting} label="Change password" />
      </form>
    </Section>
  );
};
