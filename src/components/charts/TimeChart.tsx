import React from 'react';
import { CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatShortDay, fromLocalISO, localDateISO } from '../../lib/dates';
import { AXIS, BAR, CHART_HEIGHT, CURSOR, GRID, LINE, REFERENCE, REFERENCE_LINE, SURFACE, TooltipBox } from './parts';

export interface TimePoint {
  /** Unique, also when two points share a day. */
  id: string;
  date: string;
  dot?: number;
  line: number | null;
  title: string;
  rows: { label: string; value: string }[];
}

interface TimeChartProps {
  points: TimePoint[];
  goal?: { value: number; label: string };
}

/** A line over real dates: days without data leave a gap of the right width. Can also draw single dots. */
export const TimeChart: React.FC<TimeChartProps> = ({ points, goal }) => {
  const data = points.map((point) => ({ ...point, time: fromLocalISO(point.date).getTime() }));
  const values = points.flatMap(({ dot, line }) => [dot, line]).filter((value) => value != null);
  if (goal) values.push(goal.value);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const space = Math.max((high - low) * 0.1, 0.5);
  return (
    <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
      <ComposedChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
        <CartesianGrid {...GRID} />
        <XAxis dataKey="time" type="number" scale="time" domain={['dataMin', 'dataMax']} {...AXIS} minTickGap={24}
          tickFormatter={(time: number) => formatShortDay(localDateISO(new Date(time)))} />
        <YAxis {...AXIS} width={46} allowDecimals domain={[Math.floor(low - space), Math.ceil(high + space)]} />
        <Tooltip
          cursor={CURSOR}
          content={({ active, payload }) => {
            const point = payload?.[0]?.payload as TimePoint | undefined;
            return active && point ? <TooltipBox title={point.title} rows={point.rows} /> : null;
          }}
        />
        {goal && (
          <ReferenceLine y={goal.value} {...REFERENCE_LINE}
            label={{ value: goal.label, position: 'insideBottomRight', fill: REFERENCE, fontSize: 11 }} />
        )}
        {points.some(({ dot }) => dot !== undefined) && (
          <Line dataKey="dot" stroke="none" isAnimationActive={false}
            dot={{ r: 3.5, fill: BAR, strokeWidth: 0 }} activeDot={{ r: 6, fill: BAR, stroke: SURFACE, strokeWidth: 2 }} />
        )}
        <Line dataKey="line" type="linear" stroke={LINE} strokeWidth={2} connectNulls isAnimationActive={false}
          dot={points.some(({ dot }) => dot !== undefined) ? false : { r: 4, fill: LINE, strokeWidth: 0 }}
          activeDot={{ r: 5, fill: LINE, stroke: SURFACE, strokeWidth: 2 }} />
      </ComposedChart>
    </ResponsiveContainer>
  );
};
