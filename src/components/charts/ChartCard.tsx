import React from 'react';
import { cardClass } from '../ui';

interface ChartCardProps {
  title: string;
  note?: React.ReactNode;
  /** The same numbers as the chart, for screen readers and anyone who prefers a table. */
  table?: { columns: string[]; rows: (string | number)[][] };
  /** True while newer data is loading. */
  stale?: boolean;
  children: React.ReactNode;
}

export const ChartCard: React.FC<ChartCardProps> = ({ title, note, table, stale, children }) => (
  <section aria-label={title} aria-busy={stale}
    className={`${cardClass} p-4 sm:p-5 space-y-3 transition-opacity ${stale ? 'opacity-60' : ''}`}>
    <div>
      <h2 className="font-headline text-base font-bold">{title}</h2>
      {note && <p className="text-xs text-outline mt-0.5">{note}</p>}
    </div>
    {children}
    {table && table.rows.length > 0 && (
      <details className="text-xs">
        <summary className="cursor-pointer w-fit font-bold text-primary py-1">Show as a table</summary>
        <div className="max-h-72 overflow-auto mt-2">
          <table className="w-full tabular-nums">
            <caption className="sr-only">{title}</caption>
            <thead>
              <tr>
                {table.columns.map((column, index) => (
                  <th key={column} scope="col" className={`py-1.5 pr-3 font-semibold text-outline ${index ? 'text-right' : 'text-left'}`}>{column}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row, rowIndex) => (
                <tr key={rowIndex} className="border-t border-surface-container-high">
                  {row.map((cell, index) => (
                    <td key={table.columns[index]} className={`py-1.5 pr-3 whitespace-nowrap ${index ? 'text-right' : 'text-left'}`}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    )}
  </section>
);

export const LegendItem: React.FC<{ mark: 'bar' | 'dot' | 'line' | 'dashed'; children: React.ReactNode }> = ({ mark, children }) => (
  <span className="inline-flex items-center gap-1.5 text-xs text-on-surface-variant">
    <span aria-hidden className={{
      bar: 'w-2.5 h-2.5 rounded-sm bg-chart-bar',
      dot: 'w-2.5 h-2.5 rounded-full bg-chart-bar',
      line: 'w-4 h-0.5 rounded bg-chart-line',
      dashed: 'w-4 border-t-2 border-dashed border-on-surface-variant',
    }[mark]} />
    {children}
  </span>
);
