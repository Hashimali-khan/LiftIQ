import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useProfile } from '../hooks/useProfile';
import { useDashboard } from '../hooks/useStats';

const TITLES: [prefix: string, title: string][] = [
  ['/today', 'Today'],
  ['/workouts/history', 'History'],
  ['/workouts', 'Workouts'],
  ['/exercises', 'Exercises'],
  ['/nutrition/plan', 'Nutrition plan'],
  ['/nutrition', 'Nutrition'],
  ['/analytics', 'Analytics'],
  ['/reports', 'Reports'],
  ['/coach', 'Coach'],
  ['/settings', 'Settings'],
];

export const Header: React.FC = () => {
  const { pathname } = useLocation();
  const { displayName } = useProfile();
  const streak = useDashboard().data?.streak_days;
  const title = TITLES.find(([prefix]) => pathname.startsWith(prefix))?.[1] ?? 'LiftIQ';

  return (
    <header className="fixed top-0 right-0 left-0 md:left-64 z-40 pt-safe bg-[#131315]/85 backdrop-blur-xl border-b border-[#201f22] shadow-[0_1px_12px_rgba(0,0,0,0.5)]">
      <div className="h-16 px-4 max-w-7xl mx-auto flex items-center justify-between">
        {/* Brand & Tab Title */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <img
              alt="Kinetic Obsidian Logo"
              className="h-8 w-auto object-contain shrink-0"
              src="https://lh3.googleusercontent.com/aida-public/AB6AXuA9mAGSXM6XxcStCr8x2sOQ9sOGwOvw4TT1OX6Oh-wCWBeK9AER2vpHh-pIWRez-enIb3WHF0KR_X8oOHc2GTzKNh6qYYAnOrLAlaTSXiRUOG9qOOk7M_mvWMBD0GaMfkRQoBpHM73foungg5SDFcS97JMjLzZxihTXwNUX31Ka1v1xBQ9giQTR3f-YbkevrFvWC4eQSly7YJFeIZPBJAK_MLwg6b24FjFmgWN--FENq97tOQK6rN-B"
              onError={(e) => {
                // High-visibility SVG fallback if network blocked
                (e.currentTarget as HTMLElement).style.display = 'none';
              }}
            />
            <span className="font-['Space_Grotesk'] text-xl font-bold tracking-tight text-[#e5e1e4] uppercase select-none">
              {title}
            </span>
          </div>
        </div>

        {/* Right tools: streak, settings */}
        <div className="flex items-center gap-2.5">
          {/* Hidden until it is known. Never a guess. */}
          {streak !== undefined && (
            <Link to="/today" aria-label={`Logging streak: ${streak} ${streak === 1 ? 'day' : 'days'}`}
              className="flex items-center gap-1 bg-[#2a2a2c]/90 px-3 py-1 rounded-full shadow-[0_0_12px_rgba(249,115,22,0.25)] border border-[#f97316]/30">
              <span aria-hidden className="material-symbols-outlined text-[#f97316] text-[18px]">local_fire_department</span>
              <span className="font-['Space_Grotesk'] text-xs font-bold text-[#f97316] tracking-wider">{`${streak}D`}</span>
            </Link>
          )}

          <Link
            to="/settings"
            aria-label="Open settings"
            className="flex items-center justify-center w-10 h-10 rounded-full bg-[#0e0e10] border-2 border-[#f97316] font-['Space_Grotesk'] font-bold text-[#f97316] hover:ring-2 hover:ring-[#94de2d]/40 transition-all"
          >
            {displayName.charAt(0).toUpperCase()}
          </Link>
        </div>
      </div>
    </header>
  );
};
