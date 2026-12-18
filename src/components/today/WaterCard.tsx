import React from 'react';
import { useAddWater, useRemoveWater, useWater } from '../../hooks/useWater';
import { errorMessage } from '../../lib/errors';
import { WATER_ML_PER_KG, waterGuideMl } from '../../lib/today';
import { Notice } from '../form';
import { cardClass, Icon, LoadError, Loading, plainButton } from '../ui';

const GLASS_ML = 250;
const litres = (ml: number) => `${(ml / 1000).toLocaleString(undefined, { maximumFractionDigits: 2 })} L`;

/** `weightKg` is null without a weigh-in, and undefined while it is not known. */
export const WaterCard: React.FC<{ day: string; weightKg: number | null | undefined }> = ({ day, weightKg }) => {
  const water = useWater(day);
  const add = useAddWater(day);
  const remove = useRemoveWater(day);
  const busy = add.isPending || remove.isPending;
  const failed = add.error ?? remove.error;
  const guide = waterGuideMl(weightKg ?? null);
  const total = water.data?.reduce((sum, { ml }) => sum + ml, 0) ?? 0;
  const last = water.data?.at(-1);

  return (
    <section aria-label="Water" className={`${cardClass} p-4 sm:p-5 space-y-3`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-headline text-lg font-bold flex items-center gap-2"><Icon name="water_drop" className="text-[20px] text-tertiary" /> Water</h2>
        {water.data && (
          <p className="font-headline text-sm font-bold" aria-live="polite">{guide ? `${litres(total)} of ${litres(guide)}` : litres(total)}</p>
        )}
      </div>
      {water.isPending ? (
        <Loading />
      ) : !water.data ? (
        <LoadError what="your water" error={water.error} onRetry={water.refetch} />
      ) : (
        <>
          {guide && (
            <div aria-hidden className="h-3 rounded-full bg-surface-container-highest p-0.5">
              <div className="h-full rounded-full bg-tertiary transition-all" style={{ width: `${Math.min(100, (100 * total) / guide)}%` }} />
            </div>
          )}
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={() => { remove.reset(); add.mutate(GLASS_ML); }} className={`${plainButton} flex-1`}>
              <Icon name="add" className="text-[16px]" /> {`${GLASS_ML} ml`}
            </button>
            {last && (
              <button type="button" disabled={busy} onClick={() => { add.reset(); remove.mutate(last.id); }} className={plainButton}>
                <Icon name="undo" className="text-[16px]" /> {`Undo ${last.ml} ml`}
              </button>
            )}
          </div>
          {failed && <Notice kind="error">{`Not saved. ${errorMessage(failed)}`}</Notice>}
          {weightKg !== undefined && (
            <p className="text-xs text-outline">
              {guide ? `The guide is ${WATER_ML_PER_KG} ml per kg of your body weight, a rule of thumb.` : 'Log a weigh-in to see a guide for your body weight.'}
            </p>
          )}
        </>
      )}
    </section>
  );
};
