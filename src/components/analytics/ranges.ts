import type { RangeKey } from '../../types/stats';

export const TABS = [
  { key: 'weight', label: 'Body weight', icon: 'monitor_weight', ranges: ['1w', '1m', '3m', 'all'] },
  { key: 'tonnage', label: 'Tonnage', icon: 'fitness_center', ranges: ['1m', '3m', '1y'] },
  { key: 'strength', label: '1RM strength', icon: 'trending_up', ranges: ['1m', '3m', 'all'] },
  { key: 'calories', label: 'Caloric balance', icon: 'local_fire_department', ranges: ['1w', '1m', '3m'] },
] as const satisfies readonly { key: string; label: string; icon: string; ranges: readonly RangeKey[] }[];

type Tab = (typeof TABS)[number];
export type TabKey = Tab['key'];
/** The ranges a tab offers. */
export type RangeOf<K extends TabKey> = Extract<Tab, { key: K }>['ranges'][number];

export const RANGE_LABELS: Record<RangeKey, string> = {
  '1w': 'Last 7 days',
  '1m': 'Last 30 days',
  '3m': 'Last 90 days',
  '1y': 'Last year',
  all: 'All time',
};
