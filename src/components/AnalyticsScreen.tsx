import React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CaloriesTab } from './analytics/CaloriesTab';
import { RANGE_LABELS, TABS, type RangeOf, type TabKey } from './analytics/ranges';
import { StrengthTab } from './analytics/StrengthTab';
import { TonnageTab } from './analytics/TonnageTab';
import { WeightTab } from './analytics/WeightTab';
import { Icon, pageClass, plainButton } from './ui';

export const AnalyticsScreen: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const tab = TABS.find(({ key }) => key === params.get('tab')) ?? TABS[0];
  // Not every range makes sense on every tab.
  const range = tab.ranges.find((key) => key === params.get('range')) ?? '1m';
  const go = (next: { tab?: TabKey; range?: string }) => setParams({ tab: tab.key, range, ...next }, { replace: true });

  return (
    <div className={pageClass}>
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-headline text-2xl font-bold">Trends</h1>
        <Link to="/reports" className={plainButton}><Icon name="description" /> Reports</Link>
      </div>

      <div role="group" aria-label="Metric" className="flex flex-wrap gap-2">
        {TABS.map(({ key, label, icon }) => (
          <button key={key} type="button" aria-pressed={key === tab.key} onClick={() => go({ tab: key })}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full font-headline text-xs whitespace-nowrap transition-colors cursor-pointer ${
              key === tab.key
                ? 'bg-primary-container text-on-primary font-bold shadow-[0_0_16px_rgba(249,115,22,0.3)]'
                : 'bg-surface-container-high text-on-surface-variant font-semibold hover:bg-surface-container-highest'
            }`}>
            <Icon name={icon} className="text-[16px]" /> {label}
          </button>
        ))}
      </div>

      <div role="group" aria-label="Range" className="flex p-1 rounded-full bg-surface-container-lowest border border-surface-container">
        {tab.ranges.map((key) => (
          <button key={key} type="button" aria-pressed={key === range} aria-label={RANGE_LABELS[key]} onClick={() => go({ range: key })}
            className={`flex-1 py-1.5 rounded-full font-headline text-xs uppercase transition-colors cursor-pointer border ${
              key === range
                ? 'bg-surface-container-high text-primary font-bold border-primary-container/30'
                : 'border-transparent text-outline font-semibold hover:text-on-surface'
            }`}>
            {key}
          </button>
        ))}
      </div>

      {tab.key === 'weight' && <WeightTab range={range} />}
      {tab.key === 'tonnage' && <TonnageTab range={range as RangeOf<'tonnage'>} />}
      {tab.key === 'strength' && <StrengthTab range={range} />}
      {tab.key === 'calories' && <CaloriesTab range={range as RangeOf<'calories'>} />}
    </div>
  );
};
