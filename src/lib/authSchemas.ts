import { z } from 'zod';

export const MIN_PASSWORD = 8;

const email = z.string().trim().pipe(z.email('Enter a valid email address.'));
// bcrypt, used by Supabase Auth, ignores everything after 72 bytes.
const newPassword = z
  .string()
  .min(MIN_PASSWORD, `Use at least ${MIN_PASSWORD} characters.`)
  .refine((value) => new TextEncoder().encode(value).length <= 72, 'Use a shorter password.');
// Accounts made before the 8-character rule must still be able to sign in.
const existingPassword = z.string().min(1, 'Enter your password.');

export const personName = z.string().trim().min(1, 'Enter your name.').max(80, 'Use at most 80 characters.');

export const emailSchema = z.object({ email });
export const signInSchema = z.object({ name: z.string(), email, password: existingPassword });
export const signUpSchema = z.object({ name: personName, email, password: newPassword });

const matches = (value: { password: string; confirm: string }) => value.password === value.confirm;
const mismatch = { path: ['confirm'], message: 'The passwords do not match.' };

export const resetPasswordSchema = z.object({ password: newPassword, confirm: z.string() }).refine(matches, mismatch);
export const changePasswordSchema = z
  .object({ current: existingPassword, password: newPassword, confirm: z.string() })
  .refine(matches, mismatch);
