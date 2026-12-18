import React from 'react';

interface FullScreenMessageProps {
  title: string;
  children?: React.ReactNode;
  spinner?: boolean;
}

export const FullScreenMessage: React.FC<FullScreenMessageProps> = ({ title, children, spinner }) => (
  <div className="min-h-screen bg-[#131315] flex flex-col items-center justify-center gap-4 px-6 text-center text-[#e5e1e4]">
    {spinner && (
      <div className="w-10 h-10 border-2 border-[#f97316] border-t-transparent rounded-full animate-spin" />
    )}
    <p role="status" className="font-['Space_Grotesk'] text-base font-bold">{title}</p>
    {children}
  </div>
);

export const primaryButton =
  "px-6 py-3 rounded-full bg-[#f97316] hover:bg-[#ff8c42] text-[#131315] font-['Space_Grotesk'] text-xs font-bold uppercase tracking-wider cursor-pointer transition-colors";
