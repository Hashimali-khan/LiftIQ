import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { usePlateaus } from '../hooks/useCoach';
import { useProfile } from '../hooks/useProfile';
import { ChatTab } from './coach/ChatTab';
import { OverloadTab } from './coach/OverloadTab';
import { PlateauTab } from './coach/PlateauTab';
import { WeeklyPlanTab } from './coach/WeeklyPlanTab';
import { pageClass } from './ui';

const TABS = [
  { key: 'chat', label: 'AI Coach' },
  { key: 'plateau', label: 'Plateau' },
  { key: 'overload', label: 'Overload' },
  { key: 'week', label: 'Weekly' },
] as const;

export const CoachScreen: React.FC = () => {
  const { unit } = useProfile();
  const [params, setParams] = useSearchParams();
  const tab = TABS.find(({ key }) => key === params.get('tab'))?.key ?? 'chat';
  const stalled = usePlateaus().data?.length ?? 0;

  return (
    <div className={pageClass}>
      <div role="group" aria-label="Coach" className="sticky top-16 z-20 grid grid-cols-4 gap-1 p-1 rounded-full bg-surface-container-low border border-surface-container-high">
        {TABS.map(({ key, label }) => (
          <button key={key} type="button" aria-pressed={tab === key} onClick={() => setParams({ tab: key }, { replace: true })}
            className={`py-2 px-1 rounded-full font-headline text-[11px] sm:text-xs flex items-center justify-center gap-1 whitespace-nowrap transition-colors cursor-pointer ${
              tab === key
                ? 'bg-surface-container-high text-on-surface font-bold shadow-[0_0_16px_rgba(249,115,22,0.2)]'
                : 'text-outline hover:text-on-surface'
            }`}>
            {label}
            {key === 'plateau' && stalled > 0 && (
              <span aria-label={`${stalled} found`} className="px-1.5 py-0.5 rounded-full bg-error-container text-white text-[10px] font-bold leading-none">{stalled}</span>
            )}
          </button>
        ))}
      </div>

      <p className="text-xs text-outline">Vortex AI gives general fitness information, not medical advice. For pain, injury or a health condition, see a professional.</p>

      {tab === 'chat' && <ChatTab unit={unit} />}
      {tab === 'plateau' && <PlateauTab unit={unit} />}
      {tab === 'overload' && <OverloadTab unit={unit} />}
      {tab === 'week' && <WeeklyPlanTab />}
    </div>
  );
};
