import React from 'react';
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AXIS, BAR, CHART_HEIGHT, compact, GRID, REFERENCE, REFERENCE_LINE, TooltipBox } from './parts';

export interface Column {
  /** Short text under the column. Must be unique. */
  label: string;
  title: string;
  /** Null when there is nothing to show, which is not the same as 0. */
  value: number | null;
  target?: number | null;
  rows: { label: string; value: string }[];
}

/** Columns from zero, with an optional dashed target that may differ per column. */
export const ColumnChart: React.FC<{ columns: Column[] }> = ({ columns }) => (
  <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
    <ComposedChart data={columns} margin={{ top: 8, right: 4, bottom: 0, left: 0 }}>
      <CartesianGrid {...GRID} />
      <XAxis dataKey="label" {...AXIS} minTickGap={12} interval={columns.length <= 7 ? 0 : 'equidistantPreserveStart'} />
      <YAxis {...AXIS} width={46} tickFormatter={compact} domain={[0, 'auto']} />
      <Tooltip
        cursor={{ fill: 'var(--color-surface-container-high)', opacity: 0.6 }}
        content={({ active, payload }) => {
          const column = payload?.[0]?.payload as Column | undefined;
          return active && column ? <TooltipBox title={column.title} rows={column.rows} /> : null;
        }}
      />
      <Bar dataKey="value" fill={BAR} maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false} />
      {columns.some(({ target }) => target != null) && (
        <Line dataKey="target" type="linear" {...REFERENCE_LINE} isAnimationActive={false}
          // A single day with a target would otherwise be an invisible line.
          dot={columns.filter(({ target }) => target != null).length === 1 ? { r: 3, fill: REFERENCE } : false} activeDot={false} />
      )}
    </ComposedChart>
  </ResponsiveContainer>
);
