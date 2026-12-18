import React from 'react';
import { NavLink } from 'react-router-dom';
import { NAV_ITEMS } from './navItems';

/** Bottom tab bar on phones. From `md` up, Sidebar shows the same destinations. */
export const Navigation: React.FC = () => (
  <nav
    aria-label="Main"
    className="md:hidden fixed bottom-0 w-full z-50 pb-safe bg-[#131315]/90 backdrop-blur-2xl border-t border-[#201f22] shadow-[0_-4px_24px_rgba(0,0,0,0.6)]"
  >
    <div className="flex justify-around items-center h-20 px-2 max-w-lg mx-auto">
      {NAV_ITEMS.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          className={({ isActive }) =>
            `flex flex-col items-center justify-center min-w-[52px] min-h-[48px] w-14 h-14 rounded-2xl transition-all duration-200 ${
              isActive
                ? 'text-[#94de2d] font-bold drop-shadow-[0_0_16px_rgba(148,222,45,0.4)] scale-105'
                : 'text-[#e0c0b1]/70 hover:text-[#e5e1e4] hover:bg-[#201f22]/40'
            }`
          }
        >
          {({ isActive }) => (
            <>
              <span
                aria-hidden
                className="material-symbols-outlined text-[24px]"
                style={isActive ? { fontVariationSettings: "'FILL' 1" } : {}}
              >
                {item.icon}
              </span>
              <span className="font-['Space_Grotesk'] text-[11px] tracking-wide mt-1">
                {item.label}
              </span>
            </>
          )}
        </NavLink>
      ))}
    </div>
  </nav>
);
