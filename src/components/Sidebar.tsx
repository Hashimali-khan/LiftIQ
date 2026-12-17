import React from 'react';
import { NavLink } from 'react-router-dom';
import { NAV_ITEMS } from './navItems';

export const Sidebar: React.FC = () => (
  <aside className="hidden md:flex fixed inset-y-0 left-0 z-50 w-64 bg-[#131315] border-r border-[#201f22] flex-col p-5 space-y-6">
    <div className="flex items-center gap-3">
      <div className="w-10 h-10 rounded-xl bg-[#f97316]/20 border border-[#f97316]/40 flex items-center justify-center text-[#f97316] font-['Space_Grotesk'] font-bold shadow-[0_0_12px_rgba(249,115,22,0.3)]">
        LQ
      </div>
      <div>
        <span className="font-['Space_Grotesk'] text-lg font-bold tracking-tight text-[#e5e1e4] block">
          LiftIQ
        </span>
        <span className="font-['Space_Grotesk'] text-[10px] text-[#94de2d] tracking-widest uppercase block font-semibold">
          Kinetic Obsidian
        </span>
      </div>
    </div>

    <nav aria-label="Main" className="space-y-1">
      {NAV_ITEMS.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          className={({ isActive }) =>
            `w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl border font-['Space_Grotesk'] text-xs transition-all ${
              isActive
                ? 'bg-[#201f22] text-[#94de2d] border-[#94de2d]/30 font-bold shadow-sm'
                : 'border-transparent text-[#a78b7d] hover:text-[#e5e1e4] hover:bg-[#1c1b1d] font-semibold'
            }`
          }
        >
          <span aria-hidden className="material-symbols-outlined text-[20px]">{item.icon}</span>
          <span>{item.label}</span>
        </NavLink>
      ))}
    </nav>
  </aside>
);
