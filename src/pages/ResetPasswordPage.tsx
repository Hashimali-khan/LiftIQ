import { zodResolver } from '@hookform/resolvers/zod';
import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { AuthButton, AuthCard } from '../components/AuthCard';
import { Field, inputClass, Notice } from '../components/form';
import { FullScreenMessage } from '../components/FullScreenMessage';
import { useAuth } from '../context/AuthContext';
import { emailSchema, MIN_PASSWORD, resetPasswordSchema } from '../lib/authSchemas';
import { errorMessage } from '../lib/errors';
import { endRecovery, isRecovering, linkFailed } from '../lib/recovery';
import { supabase } from '../lib/supabase';

/** Step 1: ask for the email. Step 2, opened from the email link: choose a new password. */
export const ResetPasswordPage: React.FC = () => {
  const { user, loading } = useAuth();
  if (loading) return <FullScreenMessage title="Loading…" spinner />;
  if (user && isRecovering()) return <NewPasswordForm />;
  // Already signed in without a link: the normal way is Settings, which asks for the old password.
  if (user && !linkFailed) return <Navigate to="/settings" replace />;
  return <RequestLinkForm />;
};

const RequestLinkForm: React.FC = () => {
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(emailSchema),
    defaultValues: { email: '' },
  });
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(
    linkFailed ? 'This reset link has expired or was already used. Request a new one.' : null
  );

  const onSubmit = handleSubmit(async ({ email }) => {
    setError(null);
    setSentTo(null);
    const { error: failure } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (failure) setError(errorMessage(failure));
    else setSentTo(email);
  });

  return (
    <AuthCard title="Reset password" subtitle="We'll email you a link to choose a new one.">
      {error && <Notice kind="error">{error}</Notice>}
      {sentTo && (
        <Notice kind="success">
          If {sentTo} has an account, a reset link is on its way. Check your spam folder too.
        </Notice>
      )}
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <Field label="Email Address" error={errors.email?.message}>
          {(control) => (
            <input {...control} {...register('email')} type="email" autoComplete="email" placeholder="athlete@liftiq.io" className={inputClass} />
          )}
        </Field>
        <AuthButton busy={isSubmitting} label={sentTo ? 'Send again' : 'Send reset link'} icon="send" />
      </form>
      <p className="text-center">
        <Link to="/login" className="text-xs font-semibold text-[#ffb690] hover:underline">Back to sign in</Link>
      </p>
    </AuthCard>
  );
};

const NewPasswordForm: React.FC = () => {
  const navigate = useNavigate();
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: '', confirm: '' },
  });
  const [error, setError] = useState<string | null>(null);

  const onSubmit = handleSubmit(async ({ password }) => {
    setError(null);
    const { error: failure } = await supabase.auth.updateUser({ password });
    if (failure) {
      setError(errorMessage(failure));
      return;
    }
    endRecovery();
    navigate('/today', { replace: true });
  });

  return (
    <AuthCard title="Choose a new password" subtitle="You'll stay signed in on this device.">
      {error && <Notice kind="error">{error}</Notice>}
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <Field label="New password" error={errors.password?.message} hint={`At least ${MIN_PASSWORD} characters.`}>
          {(control) => (
            <input {...control} {...register('password')} type="password" autoComplete="new-password" className={inputClass} />
          )}
        </Field>
        <Field label="Repeat new password" error={errors.confirm?.message}>
          {(control) => (
            <input {...control} {...register('confirm')} type="password" autoComplete="new-password" className={inputClass} />
          )}
        </Field>
        <AuthButton busy={isSubmitting} label="Save password" icon="lock_reset" />
      </form>
    </AuthCard>
  );
};
