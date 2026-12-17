import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useWeeklyPlan } from '../../hooks/useCoach';
import { useSaveTemplate } from '../../hooks/useTemplates';
import { errorMessage } from '../../lib/errors';
import type { PlannedDay } from '../../types/coach';
import { EQUIPMENT, vocabLabel, type Equipment } from '../../types/vocab';
import { Notice } from '../form';
import { cardClass, Chip, Icon, mainButton, plainButton } from '../ui';

const DAYS = [1, 2, 3, 4, 5, 6];

export const WeeklyPlanTab: React.FC = () => {
  const { kept, create } = useWeeklyPlan();
  const [days, setDays] = useState(3);
  const [equipment, setEquipment] = useState<Equipment[]>(['barbell', 'dumbbell', 'machine', 'cable', 'bodyweight']);

  return (
    <>
      <form className={`${cardClass} p-4 sm:p-5 space-y-4`}
        onSubmit={(event) => {
          event.preventDefault();
          if (!create.isPending) create.mutate({ days_per_week: days, equipment });
        }}>
        <p className="text-sm text-on-surface-variant">Vortex AI builds a week from the exercise library and your goal. Nothing is saved until you save a day.</p>
        <fieldset disabled={create.isPending} className="space-y-2">
          <legend className="font-headline text-sm font-bold">Training days per week</legend>
          <div className="flex flex-wrap gap-2">
            {DAYS.map((count) => <Chip key={count} active={days === count} onClick={() => setDays(count)}>{count}</Chip>)}
          </div>
        </fieldset>
        <fieldset disabled={create.isPending} className="space-y-2">
          <legend className="font-headline text-sm font-bold">Your equipment</legend>
          <div className="flex flex-wrap gap-2">
            {EQUIPMENT.map((item) => (
              <Chip key={item} active={equipment.includes(item)}
                onClick={() => setEquipment((all) => (all.includes(item) ? all.filter((other) => other !== item) : [...all, item]))}>
                {vocabLabel(item)}
              </Chip>
            ))}
          </div>
        </fieldset>
        <button type="submit" disabled={create.isPending || equipment.length === 0} className={`${mainButton} w-full`}>
          <Icon name="auto_awesome" /> {create.isPending ? 'Building your week…' : kept ? 'Build another week' : 'Build my week'}
        </button>
        {equipment.length === 0 && <p className="text-xs text-outline">Choose at least one kind of equipment.</p>}
        {create.isError && (
          <Notice kind="error">
            {`No plan was made. ${errorMessage(create.error)} You can still build a routine yourself under Workouts.`}
          </Notice>
        )}
      </form>

      {kept && (
        <section aria-label="Your week" className={`space-y-3 transition-opacity ${create.isPending ? 'opacity-60' : ''}`}>
          <p className="text-sm text-on-surface-variant break-words">{kept.plan.summary}</p>
          {kept.plan.days.map((day, index) => <DayCard key={kept.templateIds[index]} id={kept.templateIds[index]} day={day} number={index + 1} />)}
          <p className="text-xs text-outline">
            A saved routine keeps the exercises and the number of sets. Rep ranges are a guide and are not saved.
          </p>
        </section>
      )}
    </>
  );
};

const DayCard: React.FC<{ id: string; day: PlannedDay; number: number }> = ({ id, day, number }) => {
  const save = useSaveTemplate();
  return (
    <article className={`${cardClass} p-4 sm:p-5 space-y-3`}>
      <div>
        <p className="font-headline text-[11px] font-bold uppercase tracking-wider text-primary-container">{`Day ${number}`}</p>
        <h2 className="font-headline text-lg font-bold break-words">{day.name}</h2>
        <p className="text-xs text-outline break-words">{day.focus}</p>
      </div>
      <ul className="divide-y divide-surface-container-high">
        {day.exercises.map((exercise) => (
          <li key={exercise.exercise_id} className="py-2 flex items-baseline justify-between gap-3">
            <span className="min-w-0">
              <span className="block text-sm font-semibold break-words">{exercise.name}</span>
              <span className="block text-xs text-outline">{vocabLabel(exercise.muscle_group)}</span>
            </span>
            <span className="shrink-0 text-sm tabular-nums">
              {`${exercise.sets} × ${exercise.reps_min === exercise.reps_max ? exercise.reps_min : `${exercise.reps_min}–${exercise.reps_max}`}`}
            </span>
          </li>
        ))}
      </ul>
      {save.isSuccess ? (
        <Notice kind="success">
          {`Saved as “${day.name}”. `}<Link to="/workouts" className="font-bold underline">Open Workouts</Link>
        </Notice>
      ) : (
        <button type="button" disabled={save.isPending} className={plainButton}
          onClick={() => save.mutate({
            id, name: day.name, exercises: day.exercises.map(({ exercise_id, sets }) => ({ exercise_id, target_sets: sets })),
          })}>
          <Icon name="bookmark_add" /> {save.isPending ? 'Saving…' : 'Save as routine'}
        </button>
      )}
      {save.isError && <Notice kind="error">{`Not saved. ${errorMessage(save.error)}`}</Notice>}
    </article>
  );
};
