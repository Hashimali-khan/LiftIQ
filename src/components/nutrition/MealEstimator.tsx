import React, { useState } from 'react';
import { useMealEstimate } from '../../hooks/useFood';
import { useSpeechInput } from '../../hooks/useSpeechInput';
import { errorMessage } from '../../lib/errors';
import type { MealEstimate } from '../../types/nutrition';
import { Notice } from '../form';
import { Icon, iconButton, mainButton } from '../ui';

const MAX_LENGTH = 2000; // same limit as the server

interface MealEstimatorProps {
  text: string;
  onTextChange: React.Dispatch<React.SetStateAction<string>>;
  onEstimate: (estimate: MealEstimate) => void;
}

export const MealEstimator: React.FC<MealEstimatorProps> = ({ text, onTextChange, onEstimate }) => {
  const estimate = useMealEstimate();
  const [empty, setEmpty] = useState(false);
  const speech = useSpeechInput((spoken) => onTextChange((typed) => `${typed} ${spoken}`.trim().slice(0, MAX_LENGTH)));

  return (
    <section className="rounded-2xl bg-gradient-to-br from-surface-container-high via-surface-container to-surface-container-lowest p-4 sm:p-5 shadow-xl border border-surface-container-high space-y-3">
      <div className="flex items-center gap-2.5">
        <span className="flex items-center justify-center w-8 h-8 rounded-full bg-primary-container text-on-primary shadow-[0_0_16px_rgba(249,115,22,0.5)]">
          <Icon name="auto_awesome" />
        </span>
        <h2 className="font-headline text-base sm:text-lg font-bold">AI meal estimator</h2>
      </div>
      <p className="text-xs sm:text-sm text-on-surface-variant/80">
        Describe what you ate, for example “2 rotis with chicken curry and cucumber salad”. You check the numbers before anything is saved.
      </p>
      <form className="flex flex-col sm:flex-row gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const meal = text.trim();
          setEmpty(!meal);
          if (meal && !estimate.isPending) estimate.mutate(meal, { onSuccess: onEstimate });
        }}>
        <div className="flex items-center gap-1 flex-1 pl-3 pr-1 rounded-xl bg-surface-container-lowest border border-surface-container-highest focus-within:border-primary-container">
          <input aria-label="What did you eat?" placeholder="What did you eat?" maxLength={MAX_LENGTH} value={text}
            disabled={estimate.isPending} onChange={(event) => onTextChange(event.target.value)}
            className="flex-1 min-w-0 py-3 bg-transparent outline-none text-sm placeholder:text-outline" />
          {speech.supported && (
            <button type="button" aria-pressed={speech.listening} onClick={speech.toggle} disabled={estimate.isPending}
              aria-label={speech.listening ? 'Stop listening' : 'Speak your meal'}
              className={`${iconButton} ${speech.listening ? 'text-primary-container animate-pulse' : ''}`}>
              <Icon name="mic" filled={speech.listening} />
            </button>
          )}
        </div>
        <button type="submit" disabled={estimate.isPending} className={mainButton}>
          {estimate.isPending ? 'Estimating…' : 'Estimate with AI'}
        </button>
      </form>
      {speech.listening && <p role="status" className="text-xs text-outline">Listening…</p>}
      {empty && !text.trim() && <Notice kind="error">Describe your meal first.</Notice>}
      {speech.problem && <Notice kind="error">{speech.problem}</Notice>}
      {estimate.isError && !estimate.isPending && (
        <Notice kind="error">{`${errorMessage(estimate.error)} You can still add food yourself with Quick log.`}</Notice>
      )}
    </section>
  );
};
