import React from 'react';

/** The centred card shared by sign-in, registration and password reset. */
export const AuthCard: React.FC<{ title: string; subtitle: string; children: React.ReactNode }> = ({
  title, subtitle, children,
}) => (
  <div className="min-h-screen bg-[#131315] text-[#e5e1e4] flex flex-col justify-center items-center px-4 py-12 relative overflow-hidden">
    {/* Background kinetic ambient glows */}
    <div className="absolute top-1/4 -left-20 w-72 h-72 bg-[#f97316]/10 rounded-full blur-3xl pointer-events-none" />
    <div className="absolute bottom-1/4 -right-20 w-80 h-80 bg-[#94de2d]/10 rounded-full blur-3xl pointer-events-none" />

    <div className="w-full max-w-md bg-[#1c1b1d] border border-[#2a2a2c] rounded-3xl p-6 sm:p-8 shadow-2xl relative z-10 space-y-6">
      <div className="text-center space-y-2">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-[#0e0e10] border border-[#f97316]/40 text-[#f97316] shadow-[0_0_24px_rgba(249,115,22,0.25)] mx-auto">
          <span aria-hidden className="material-symbols-outlined text-3xl font-bold">bolt</span>
        </div>
        <div>
          <span className="font-['Space_Grotesk'] text-[11px] uppercase tracking-widest text-[#f97316] font-bold">
            Kinetic Obsidian
          </span>
          <h1 className="font-['Space_Grotesk'] text-2xl sm:text-3xl font-bold text-[#e5e1e4] tracking-tight">
            {title}
          </h1>
          <p className="text-xs text-[#e0c0b1]/70 mt-1">{subtitle}</p>
        </div>
      </div>
      {children}
    </div>

    <div className="mt-8 text-center text-[11px] text-[#a78b7d] font-['Space_Grotesk'] tracking-widest uppercase">
      Protected by Supabase Row-Level Security • Epley PR Engine v2.0
    </div>
  </div>
);

interface AuthButtonProps {
  busy: boolean;
  label: string;
  icon: string;
  tone?: 'orange' | 'lime';
}

export const AuthButton: React.FC<AuthButtonProps> = ({ busy, label, icon, tone = 'orange' }) => (
  <button
    type="submit"
    disabled={busy}
    className={`w-full py-3.5 rounded-full font-['Space_Grotesk'] text-xs font-bold uppercase tracking-wider transition-all cursor-pointer shadow-lg flex items-center justify-center gap-2 text-[#131315] hover:opacity-95 disabled:opacity-60 ${
      tone === 'orange'
        ? 'bg-gradient-to-r from-[#f97316] to-[#ff8c42] shadow-[0_0_24px_rgba(249,115,22,0.3)]'
        : 'bg-gradient-to-r from-[#94de2d] to-[#7ac100] shadow-[0_0_24px_rgba(148,222,45,0.3)]'
    }`}
  >
    {busy ? (
      <span role="status" aria-label="Please wait" className="w-4 h-4 border-2 border-[#131315] border-t-transparent rounded-full animate-spin" />
    ) : (
      <>
        <span>{label}</span>
        <span aria-hidden className="material-symbols-outlined text-[16px]">{icon}</span>
      </>
    )}
  </button>
);
