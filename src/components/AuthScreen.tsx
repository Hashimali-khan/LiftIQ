import { zodResolver } from '@hookform/resolvers/zod';
import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { MIN_PASSWORD, signInSchema, signUpSchema } from '../lib/authSchemas';
import { errorMessage } from '../lib/errors';
import { supabase } from '../lib/supabase';
import { AuthButton, AuthCard } from './AuthCard';
import { Field, inputClass, Notice } from './form';

interface AuthScreenProps {
  mode: 'signin' | 'signup';
}

const tab = "py-2.5 rounded-lg transition-all text-center border";
const idleTab = 'border-transparent text-[#a78b7d] hover:text-[#e5e1e4]';

export const AuthScreen: React.FC<AuthScreenProps> = ({ mode }) => {
  const { isConfigured } = useAuth();
  const isSignUp = mode === 'signup';
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(isSignUp ? signUpSchema : signInSchema),
    defaultValues: { name: '', email: '', password: '' },
  });
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  // The address waiting for email confirmation, if any.
  const [unconfirmedEmail, setUnconfirmedEmail] = useState<string | null>(null);
  const [isResending, setIsResending] = useState(false);

  const onSubmit = handleSubmit(async ({ name, email, password }) => {
    setError(null);
    setSuccess(null);
    setUnconfirmedEmail(null);
    if (!isConfigured) {
      setError('Supabase is not configured yet. Please update .env');
      return;
    }
    if (isSignUp) {
      const { data, error: failure } = await supabase.auth.signUp({
        email, password, options: { data: { name, full_name: name } },
      });
      if (failure) {
        setError(errorMessage(failure));
      } else if (!data.session) {
        setUnconfirmedEmail(email);
        setSuccess(`Almost done. Open the confirmation link we sent to ${email}, then sign in.`);
      }
      return; // With a session, the route guard moves on to onboarding.
    }
    const { error: failure } = await supabase.auth.signInWithPassword({ email, password });
    if (!failure) return;
    if (failure.code === 'email_not_confirmed' || /email not confirmed/i.test(failure.message)) {
      setUnconfirmedEmail(email);
      setError('Confirm your email address before signing in.');
    } else if (/invalid login credentials/i.test(failure.message)) {
      setError('Wrong email or password. No account yet? Use the REGISTER tab.');
    } else {
      setError(errorMessage(failure));
    }
  });

  const resendConfirmation = async () => {
    if (!unconfirmedEmail) return;
    setIsResending(true);
    setError(null);
    setSuccess(null);
    const { error: failure } = await supabase.auth.resend({ type: 'signup', email: unconfirmedEmail });
    if (failure) setError(errorMessage(failure));
    else setSuccess(`Confirmation link sent to ${unconfirmedEmail}. Please check your inbox and spam folder.`);
    setIsResending(false);
  };

  return (
    <AuthCard title="LiftIQ Athlete Access" subtitle="AI-assisted biomechanical strength & nutrition tracking.">
      {!isConfigured && (
        <div className="bg-[#241a12] border border-[#f97316]/40 rounded-xl p-3.5 space-y-2 text-xs">
          <div className="flex items-center gap-2 text-[#f97316] font-bold font-['Space_Grotesk']">
            <span aria-hidden className="material-symbols-outlined text-[18px]">warning</span>
            <span>Supabase Keys Awaiting In .env</span>
          </div>
          <p className="text-[#e0c0b1]/80 text-[11px] leading-relaxed">
            Set <code className="text-[#f97316]">VITE_SUPABASE_URL</code> and{' '}
            <code className="text-[#f97316]">VITE_SUPABASE_ANON_KEY</code> in <code>.env</code>, then restart.
          </p>
        </div>
      )}

      {/* Tab Switcher: Sign In vs Sign Up */}
      <nav aria-label="Account" className="grid grid-cols-2 p-1 bg-[#0e0e10] border border-[#2a2a2c] rounded-xl font-['Space_Grotesk'] text-xs font-bold">
        <Link
          to="/login"
          aria-current={isSignUp ? undefined : 'page'}
          className={`${tab} ${isSignUp ? idleTab : 'bg-[#1c1b1d] text-[#f97316] shadow-[0_0_12px_rgba(249,115,22,0.2)] border-[#f97316]/30'}`}
        >
          SIGN IN
        </Link>
        <Link
          to="/register"
          aria-current={isSignUp ? 'page' : undefined}
          className={`${tab} ${isSignUp ? 'bg-[#1c1b1d] text-[#94de2d] shadow-[0_0_12px_rgba(148,222,45,0.2)] border-[#94de2d]/30' : idleTab}`}
        >
          REGISTER
        </Link>
      </nav>

      {error && <Notice kind="error">{error}</Notice>}
      {success && <Notice kind="success">{success}</Notice>}
      {unconfirmedEmail && (
        <div className="p-3.5 bg-[#251810] border border-[#f97316]/60 rounded-xl space-y-2.5 text-xs text-[#ffdbca]">
          <div className="flex items-center gap-1.5 font-bold font-['Space_Grotesk'] text-[#f97316]">
            <span aria-hidden className="material-symbols-outlined text-[16px]">mail</span>
            <span>Verification Required</span>
          </div>
          <p className="text-[11px] leading-relaxed text-[#e0c0b1]/80">
            Check your inbox for a confirmation link, or resend it below:
          </p>
          <button
            type="button"
            onClick={() => void resendConfirmation()}
            disabled={isResending}
            className="w-full py-2 bg-[#f97316]/20 hover:bg-[#f97316]/30 text-[#f97316] font-['Space_Grotesk'] text-xs font-bold rounded-lg border border-[#f97316]/40 cursor-pointer flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
          >
            <span aria-hidden className="material-symbols-outlined text-[14px]">send</span>
            <span>{isResending ? 'Sending…' : 'Resend Confirmation Email'}</span>
          </button>
          {import.meta.env.DEV && (
            <div className="text-[10px] text-[#a78b7d] border-t border-[#353437] pt-2">
              💡 <strong>Dev only:</strong> Supabase Dashboard &rarr; <em>Authentication &rarr; Providers &rarr; Email</em> &rarr; turn off <strong>&quot;Confirm email&quot;</strong>.
            </div>
          )}
        </div>
      )}

      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {isSignUp && (
          <Field label="Athlete Name" error={errors.name?.message}>
            {(control) => (
              <input {...control} {...register('name')} autoComplete="name" placeholder="Alex Mercer" className={inputClass} />
            )}
          </Field>
        )}
        <Field label="Email Address" error={errors.email?.message}>
          {(control) => (
            <input {...control} {...register('email')} type="email" autoComplete="email" placeholder="athlete@liftiq.io" className={inputClass} />
          )}
        </Field>
        <Field
          label="Password"
          error={errors.password?.message}
          hint={isSignUp ? `At least ${MIN_PASSWORD} characters.` : undefined}
        >
          {(control) => (
            <input {...control} {...register('password')} type="password" autoComplete={isSignUp ? 'new-password' : 'current-password'} placeholder="••••••••" className={inputClass} />
          )}
        </Field>
        {!isSignUp && (
          <div className="text-right">
            <Link to="/reset-password" className="text-xs font-semibold text-[#ffb690] hover:underline">
              Forgot password?
            </Link>
          </div>
        )}
        {isSignUp ? (
          <AuthButton busy={isSubmitting} tone="lime" label="Initialize Athlete Profile" icon="person_add" />
        ) : (
          <AuthButton busy={isSubmitting} label="Enter Biometric Cockpit" icon="arrow_forward" />
        )}
      </form>
    </AuthCard>
  );
};
