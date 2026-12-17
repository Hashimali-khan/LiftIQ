// Runs when the module loads, BEFORE the Supabase client reads and clears the URL.
// A password-reset email link comes back as #access_token=…&type=recovery, or as
// #error=…&error_code=otp_expired when it is old or already used.

const KEY = 'liftiq:password-recovery';
const RESET_PATH = '/reset-password';

const hash = new URLSearchParams(window.location.hash.slice(1));
const cameFromLink = hash.get('type') === 'recovery';

/** True when an email link failed, so the page can explain it. */
export const linkFailed = hash.has('error');

if (cameFromLink) {
  sessionStorage.setItem(KEY, '1'); // survives a reload of the form
  // Supabase falls back to the Site URL when /reset-password is not in its allow list.
  if (window.location.pathname !== RESET_PATH) {
    window.history.replaceState(null, '', RESET_PATH + window.location.hash);
  }
}

/** True while the user may set a new password without typing the old one. */
export const isRecovering = () => sessionStorage.getItem(KEY) !== null;
export const endRecovery = () => sessionStorage.removeItem(KEY);
