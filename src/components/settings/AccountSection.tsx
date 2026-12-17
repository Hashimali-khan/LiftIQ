import { useMutation } from '@tanstack/react-query';
import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import { errorMessage } from '../../lib/errors';
import { Field, inputClass, Notice } from '../form';
import { Section } from './Section';

const CONFIRMATION = 'DELETE';

export const AccountSection: React.FC = () => {
  const { signOut } = useAuth();
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState('');
  const logOut = useMutation({ mutationFn: signOut });
  const deleteAccount = useMutation({
    mutationFn: async () => {
      await api<void>('/me', { method: 'DELETE' });
      await signOut();
    },
  });

  return (
    <>
      <button
        type="button"
        disabled={logOut.isPending}
        onClick={() => logOut.mutate()}
        className="w-full py-3 rounded-full bg-[#201f22] hover:bg-[#2a2a2c] text-[#e5e1e4] font-['Space_Grotesk'] text-xs font-bold uppercase tracking-wider border border-[#353437] cursor-pointer disabled:opacity-50"
      >
        Log out
      </button>

      <Section title="Delete account" danger>
        <p className="text-sm text-[#e0c0b1]/80">
          This permanently deletes your account, workouts, meals and weigh-ins. It cannot be undone.
        </p>
        {confirming ? (
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (typed === CONFIRMATION) deleteAccount.mutate();
            }}
          >
            <Field label={`Type ${CONFIRMATION} to confirm`}>
              {(props) => (
                <input {...props} autoFocus autoComplete="off" autoCapitalize="characters" spellCheck={false}
                  value={typed} onChange={(event) => setTyped(event.target.value)} className={inputClass} />
              )}
            </Field>
            {deleteAccount.isError && <Notice kind="error">{errorMessage(deleteAccount.error)}</Notice>}
            <div className="flex gap-3">
              <button type="button" disabled={deleteAccount.isPending}
                onClick={() => { setConfirming(false); setTyped(''); deleteAccount.reset(); }}
                className="flex-1 py-3 rounded-full border border-[#353437] text-xs font-bold text-[#e5e1e4] cursor-pointer disabled:opacity-50">
                Cancel
              </button>
              <button type="submit" disabled={typed !== CONFIRMATION || deleteAccount.isPending}
                className="flex-1 py-3 rounded-full bg-red-700 text-white text-xs font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed">
                {deleteAccount.isPending ? 'Deleting…' : 'Delete my account'}
              </button>
            </div>
          </form>
        ) : (
          <button type="button" onClick={() => setConfirming(true)}
            className="w-full py-3 rounded-full bg-red-950/60 hover:bg-red-900/80 text-red-300 font-['Space_Grotesk'] text-xs font-semibold border border-red-800/40 cursor-pointer">
            Delete account…
          </button>
        )}
      </Section>
    </>
  );
};
