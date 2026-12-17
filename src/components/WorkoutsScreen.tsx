import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTemplateRuns, useTemplates } from '../hooks/useTemplates';
import { useActiveWorkout, useStartWorkout } from '../hooks/useWorkout';
import { formatDay } from '../lib/dates';
import { errorCode, errorMessage } from '../lib/errors';
import { nextTemplate } from '../lib/workoutStats';
import type { WorkoutTemplate } from '../types/workout';
import { Notice } from './form';
import { cardClass, Icon, LoadError, Loading, mainButton, pageClass, plainButton } from './ui';
import { HistoryList } from './workouts/HistoryList';
import { RoutineList } from './workouts/RoutineList';

const defaultName = () => `${new Date().toLocaleDateString(undefined, { weekday: 'long' })} workout`;

export const WorkoutsScreen: React.FC = () => {
  const navigate = useNavigate();
  const active = useActiveWorkout();
  const templates = useTemplates();
  const runs = useTemplateRuns();
  const start = useStartWorkout();

  const begin = (template: WorkoutTemplate | null) =>
    start.mutate(
      { name: template?.name ?? defaultName(), templateId: template?.id ?? null },
      { onSuccess: (id) => navigate(`/workouts/${id}`) }
    );
  const upNext = runs.data && nextTemplate(templates.data ?? [], runs.data);
  const loggedSets = active.data?.exercises.reduce((sum, exercise) => sum + exercise.sets.length, 0) ?? 0;

  return (
    <div className={pageClass}>
      <section className="rounded-2xl bg-gradient-to-br from-surface-container-high to-surface-container-low p-5 border border-primary-container/40 space-y-4">
        {active.isPending ? (
          <Loading label="Checking for a workout in progress…" />
        ) : active.data === undefined ? (
          <LoadError what="your current workout" error={active.error} onRetry={active.refetch} />
        ) : active.data ? (
          <>
            <div>
              <p className="font-headline text-xs font-bold text-primary-container uppercase tracking-wider">In progress</p>
              <h2 className="font-headline text-2xl font-bold break-words">{active.data.name}</h2>
              <p className="text-xs text-on-surface-variant mt-1">
                {`Started ${formatDay(active.data.started_at)} · ${active.data.exercises.length} ${active.data.exercises.length === 1 ? 'exercise' : 'exercises'} · ${loggedSets} ${loggedSets === 1 ? 'set' : 'sets'} logged`}
              </p>
            </div>
            <Link to={`/workouts/${active.data.id}`} className={`${mainButton} w-full`}><Icon name="play_arrow" /> Resume workout</Link>
          </>
        ) : (
          <>
            <div>
              <p className="font-headline text-xs font-bold text-primary-container uppercase tracking-wider">{upNext ? 'Up next' : 'Ready to train?'}</p>
              <h2 className="font-headline text-2xl font-bold break-words">{upNext?.name ?? 'Start a workout'}</h2>
              <p className="text-xs text-on-surface-variant mt-1">
                {upNext
                  ? upNext.exercises.map((item) => item.exercise.name).join(' · ')
                  : 'Add exercises as you go. You can save the workout as a routine afterwards.'}
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              {upNext && (
                <button type="button" disabled={start.isPending} onClick={() => begin(upNext)} className={`${mainButton} flex-1`}>
                  <Icon name="play_arrow" /> {start.isPending ? 'Starting…' : 'Start routine'}
                </button>
              )}
              <button type="button" disabled={start.isPending} onClick={() => begin(null)} className={`${upNext ? plainButton : mainButton} flex-1`}>
                {start.isPending && !upNext ? 'Starting…' : 'Start empty workout'}
              </button>
            </div>
          </>
        )}
        {start.isError && (
          <Notice kind="error">
            {errorCode(start.error) === '23505'
              ? 'You already have a workout in progress. Finish or delete it before you start another.'
              : `Workout not started. ${errorMessage(start.error)}`}
          </Notice>
        )}
      </section>

      <RoutineList onStart={begin} starting={start.isPending} />

      <Link to="/exercises" className={`${cardClass} p-4 flex items-center gap-3 hover:bg-surface-container transition-colors`}>
        <Icon name="fitness_center" className="text-[20px] text-primary" />
        <span className="flex-1 font-headline text-sm font-bold">Exercise library</span>
        <Icon name="chevron_right" className="text-[18px] text-outline" />
      </Link>

      <section className="space-y-3">
        <h2 className="font-headline text-lg font-bold">History</h2>
        <HistoryList />
      </section>
    </div>
  );
};
