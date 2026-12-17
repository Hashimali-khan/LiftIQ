import React from 'react';

export const Section: React.FC<{ title: string; danger?: boolean; children: React.ReactNode }> = ({
  title, danger, children,
}) => (
  <section className={`bg-[#1c1b1d] border rounded-2xl p-5 space-y-4 ${danger ? 'border-red-800/40' : 'border-[#2a2a2c]'}`}>
    <h2 className="font-['Space_Grotesk'] text-base font-bold text-[#e5e1e4]">{title}</h2>
    {children}
  </section>
);

export const SaveButton: React.FC<{ busy: boolean; label?: string }> = ({ busy, label = 'Save' }) => (
  <button
    type="submit"
    disabled={busy}
    className="w-full py-3 rounded-full bg-[#f97316] hover:bg-[#ff8c42] text-[#131315] font-['Space_Grotesk'] text-xs font-bold uppercase tracking-wider cursor-pointer transition-colors disabled:opacity-60"
  >
    {busy ? 'Saving…' : label}
  </button>
);
