import React from 'react';
import { Link } from 'react-router-dom';
import { useBeginWorkout } from '../../hooks/useBeginWorkout';
import { useTemplateRuns, useTemplates } from '../../hooks/useTemplates';
import { formatDay, formatMinutes } from '../../lib/dates';
import { nextTemplate, typicalMinutes } from '../../lib/workoutStats';
import type { Dashboard } from '../../types/stats';
import { vocabLabel } from '../../types/vocab';
import { Notice } from '../form';
import { cardClass, Icon, LoadError, Loading, mainButton, plainButton } from '../ui';

const card = `${cardClass} snap-center shrink-0 w-[85%] sm:w-80 p-4 flex flex-col justify-between gap-4`;

export const TemplateCarousel: React.FC<{ session: Dashboard['session'] | undefined }> = ({ session }) => {
  const templates = useTemplates();
  const runs = useTemplateRuns();
  const { begin, isPending, problem } = useBeginWorkout();
  const upNext = runs.data && nextTemplate(templates.data ?? [], runs.data);
  // The one to do next comes first.
  const ordered = [...(templates.data ?? [])].sort((a, b) => Number(b === upNext) - Number(a === upNext));
  const open = session?.in_progress ? session : null;

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-headline text-lg font-bold">Your routines</h2>
        <Link to="/workouts" className="text-xs font-bold text-primary hover:underline">All workouts</Link>
      </div>
      {problem && <Notice kind="error">{problem}</Notice>}
      {open && (
        <Link to={`/workouts/${open.id}`} className={`${mainButton} w-full`}><Icon name="play_arrow" /> {`Resume ${open.name}`}</Link>
      )}
      {/* The order depends on the past runs. Cards that move later would leave the list scrolled. */}
      {templates.isPending || runs.isPending ? (
        <Loading label="Loading your routines…" />
      ) : !templates.data ? (
        <LoadError what="your routines" error={templates.error} onRetry={templates.refetch} />
      ) : ordered.length === 0 ? (
        <div className={`${cardClass} p-5 space-y-3`}>
          <p className="text-sm text-on-surface-variant">You have no routines yet. Create one under Workouts, or start with an empty workout.</p>
          {!open && <button type="button" disabled={isPending} onClick={() => begin(null)} className={mainButton}>{isPending ? 'Starting…' : 'Start empty workout'}</button>}
        </div>
      ) : (
        <ul className="flex gap-3 overflow-x-auto snap-x snap-mandatory no-scrollbar -mx-4 px-4">
          {ordered.map((template) => {
            const minutes = typicalMinutes(template.id, runs.data ?? []);
            const lastRun = runs.data?.find((run) => run.template_id === template.id);
            const muscles = [...new Set(template.exercises.map((item) => vocabLabel(item.exercise.muscle_group)))];
            return (
              <li key={template.id} className={card}>
                <div>
                  {template === upNext && <p className="font-headline text-[10px] font-bold uppercase tracking-wider text-primary-container">Up next</p>}
                  <h3 className="font-headline text-xl font-bold break-words">{template.name}</h3>
                  <p className="text-xs text-on-surface-variant mt-0.5">{muscles.join(' · ')}</p>
                  <p className="text-xs text-outline mt-2">
                    {[
                      `${template.exercises.length} ${template.exercises.length === 1 ? 'exercise' : 'exercises'}`,
                      minutes !== null && `usually ${formatMinutes(minutes)}`,
                      lastRun ? `last ${formatDay(lastRun.started_at)}` : runs.data && 'not done yet',
                    ].filter(Boolean).join(' · ')}
                  </p>
                </div>
                {!open && (
                  <button type="button" disabled={isPending} onClick={() => begin(template)} aria-label={`Start ${template.name}`}
                    className={template === upNext ? mainButton : plainButton}>
                    <Icon name="play_arrow" /> {isPending ? 'Starting…' : 'Start workout'}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
