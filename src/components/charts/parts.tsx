import React from 'react';

export const CHART_HEIGHT = 240;
export const BAR = 'var(--color-chart-bar)';
export const LINE = 'var(--color-chart-line)';
export const REFERENCE = 'var(--color-on-surface-variant)';
export const SURFACE = 'var(--color-surface-container-low)';

export const GRID = { vertical: false, stroke: 'var(--color-surface-container-highest)' } as const;
export const AXIS = {
  tick: { fill: 'var(--color-outline)', fontSize: 11 },
  tickLine: false,
  axisLine: false,
  tickMargin: 8,
} as const;
export const CURSOR = { stroke: 'var(--color-outline)', strokeWidth: 1 };
export const REFERENCE_LINE = { stroke: REFERENCE, strokeWidth: 1.5, strokeDasharray: '6 4' };

/** 8200 -> '8,200', 12500 -> '12.5K' */
export const compact = (value: number) =>
  Math.abs(value) < 10_000
    ? value.toLocaleString()
    : new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(value);

export const TooltipBox: React.FC<{ title: string; rows: { label: string; value: string }[] }> = ({ title, rows }) => (
  <div className="rounded-xl bg-surface-container-high border border-surface-container-highest px-3 py-2 shadow-xl">
    <p className="text-[11px] text-outline">{title}</p>
    {rows.map(({ label, value }) => (
      <p key={label} className="text-xs text-on-surface-variant">
        <strong className="text-sm text-on-surface">{value}</strong> {label}
      </p>
    ))}
  </div>
);
