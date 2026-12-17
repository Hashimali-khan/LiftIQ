import React, { useState } from 'react';
import { useDeleteWeighIn, useWeightHistory } from '../../hooks/useWeights';
import { formatDay } from '../../lib/dates';
import { formatWeight, formatWeightChange, type WeightUnit } from '../../lib/units';
import type { WeightEntry } from '../../types/stats';
import { cardClass, ConfirmDialog, Empty, Icon, iconButton, LoadError, Loading, Modal, plainButton } from '../ui';
import { WeighInForm } from './WeighInForm';

export const WeightHistory: React.FC<{ unit: WeightUnit; onChanged: (message: string) => void }> = ({ unit, onChanged }) => {
  const { data, isPending, error, refetch, hasNextPage, fetchNextPage, isFetchingNextPage, isFetchNextPageError } = useWeightHistory();
  const remove = useDeleteWeighIn();
  const [dialog, setDialog] = useState<{ kind: 'edit' | 'delete'; entry: WeightEntry } | null>(null);
  const close = () => setDialog(null);
  const entries = data?.pages.flatMap((page) => page.entries) ?? [];

  return (
    <section className="space-y-3">
      <h2 className="font-headline text-lg font-bold">All weigh-ins</h2>
      {isPending ? (
        <Loading label="Loading your weigh-ins…" />
      ) : !data ? (
        <LoadError what="your weigh-ins" error={error} onRetry={refetch} />
      ) : entries.length === 0 ? (
        <Empty>Your weigh-ins appear here.</Empty>
      ) : (
        <ul className="space-y-2">
          {entries.map((entry, index) => {
            const before = entries[index + 1] ?? data.pages.at(-1)?.older;
            return (
              <li key={entry.id} className={`${cardClass} pl-4 pr-2 py-2.5 flex items-center gap-2`}>
                <div className="flex-1 min-w-0">
                  <p className="font-headline text-base font-bold tabular-nums">{formatWeight(entry.weight_kg, unit)}</p>
                  <p className="text-xs text-outline">{[formatDay(entry.measured_on), entry.note].filter(Boolean).join(' · ')}</p>
                </div>
                {before && (
                  <p className="text-xs text-on-surface-variant tabular-nums" title="Change since the weigh-in before">
                    {formatWeightChange(entry.weight_kg - before.weight_kg, unit)}
                  </p>
                )}
                <button type="button" aria-label={`Edit the weigh-in of ${formatDay(entry.measured_on)}`} className={iconButton}
                  onClick={() => setDialog({ kind: 'edit', entry })}><Icon name="edit" /></button>
                <button type="button" aria-label={`Delete the weigh-in of ${formatDay(entry.measured_on)}`} className={iconButton}
                  onClick={() => setDialog({ kind: 'delete', entry })}><Icon name="delete" /></button>
              </li>
            );
          })}
        </ul>
      )}
      {isFetchNextPageError && <LoadError what="more weigh-ins" error={error} onRetry={fetchNextPage} />}
      {hasNextPage && !isFetchNextPageError && (
        <button type="button" disabled={isFetchingNextPage} onClick={() => void fetchNextPage()} className={`${plainButton} w-full`}>
          {isFetchingNextPage ? 'Loading…' : 'Load more'}
        </button>
      )}

      {dialog?.kind === 'edit' && (
        <Modal title={`Weigh-in of ${formatDay(dialog.entry.measured_on)}`} onClose={close}>
          <WeighInForm unit={unit} entry={dialog.entry} onSaved={(message) => { close(); onChanged(message); }} />
        </Modal>
      )}
      {dialog?.kind === 'delete' && (
        <ConfirmDialog title="Delete this weigh-in?" confirmLabel="Delete" onClose={close}
          onConfirm={async () => {
            await remove.mutateAsync(dialog.entry.id);
            onChanged('Weigh-in deleted.');
          }}>
          {`${formatWeight(dialog.entry.weight_kg, unit)} on ${formatDay(dialog.entry.measured_on)} will be removed.`}
        </ConfirmDialog>
      )}
    </section>
  );
};
