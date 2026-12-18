import React, { useState } from 'react';
import { useDebounced } from '../../hooks/useDebounced';
import { useExercises, useFavourites, useSetFavourite } from '../../hooks/useExercises';
import { errorMessage } from '../../lib/errors';
import { matchesSearch } from '../../lib/exerciseSchema';
import { EQUIPMENT, MUSCLE_GROUPS, vocabLabel, type Equipment, type MuscleGroup } from '../../types/vocab';
import type { Exercise } from '../../types/workout';
import { inputClass, Notice } from '../form';
import { Chip, Empty, Icon, iconButton, LoadError, Loading, plainButton } from '../ui';
import { ExerciseFormDialog } from './ExerciseFormDialog';

/** Search, filters, favourites and "New exercise". What a click does is up to the caller. */
export const ExerciseBrowser: React.FC<{ onSelect: (exercise: Exercise) => void; disabled?: boolean }> = ({
  onSelect, disabled,
}) => {
  const exercises = useExercises();
  const favourites = useFavourites();
  const setFavourite = useSetFavourite();
  const [typed, setTyped] = useState('');
  const search = useDebounced(typed.trim());
  const [muscle, setMuscle] = useState<MuscleGroup | null>(null);
  const [equipment, setEquipment] = useState<Equipment | null>(null);
  const [only, setOnly] = useState<'favourites' | 'mine' | null>(null);
  const [creating, setCreating] = useState(false);

  const favouriteIds = new Set(favourites.data);
  const shown = (exercises.data ?? []).filter((exercise) =>
    (!muscle || exercise.muscle_group === muscle)
    && (!equipment || exercise.equipment === equipment)
    && (only !== 'favourites' || favouriteIds.has(exercise.id))
    && (only !== 'mine' || exercise.user_id !== null)
    && matchesSearch(exercise, search)
  );

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <input type="search" aria-label="Search exercises" placeholder="Search by name, muscle or equipment"
          value={typed} onChange={(event) => setTyped(event.target.value)} className={inputClass} />
        <button type="button" onClick={() => setCreating(true)} className={`${plainButton} shrink-0`}>
          <Icon name="add" /> New
        </button>
      </div>

      <div role="group" aria-label="Muscle group" className="flex gap-1.5 overflow-x-auto no-scrollbar">
        <Chip active={muscle === null} onClick={() => setMuscle(null)}>All muscles</Chip>
        {MUSCLE_GROUPS.map((value) => (
          <Chip key={value} active={muscle === value} onClick={() => setMuscle(muscle === value ? null : value)}>
            {vocabLabel(value)}
          </Chip>
        ))}
      </div>
      <div role="group" aria-label="Equipment" className="flex gap-1.5 overflow-x-auto no-scrollbar">
        <Chip active={equipment === null} onClick={() => setEquipment(null)}>All equipment</Chip>
        {EQUIPMENT.map((value) => (
          <Chip key={value} active={equipment === value} onClick={() => setEquipment(equipment === value ? null : value)}>
            {vocabLabel(value)}
          </Chip>
        ))}
      </div>
      <div className="flex items-center gap-1.5">
        <Chip active={only === 'favourites'} onClick={() => setOnly(only === 'favourites' ? null : 'favourites')}>★ Favourites</Chip>
        <Chip active={only === 'mine'} onClick={() => setOnly(only === 'mine' ? null : 'mine')}>My exercises</Chip>
        {exercises.data && (
          <span role="status" className="ml-auto text-xs text-outline font-headline">{shown.length} found</span>
        )}
      </div>

      {favourites.isError && <LoadError what="your favourites" error={favourites.error} onRetry={favourites.refetch} />}
      {setFavourite.isError && <Notice kind="error">{`Favourite not changed. ${errorMessage(setFavourite.error)}`}</Notice>}

      {exercises.isPending ? (
        <Loading label="Loading exercises…" />
      ) : !exercises.data ? (
        <LoadError what="the exercises" error={exercises.error} onRetry={exercises.refetch} />
      ) : shown.length === 0 ? (
        <Empty>
          <p>No exercise matches.</p>
          {search && (
            <button type="button" onClick={() => setCreating(true)} className={`${plainButton} mt-3`}>
              {`Create “${search}”`}
            </button>
          )}
        </Empty>
      ) : (
        <ul className="space-y-2">
          {shown.map((exercise) => {
            const favourite = favouriteIds.has(exercise.id);
            return (
              <li key={exercise.id} className="flex items-center gap-1 pr-1.5 rounded-xl bg-surface-container-low border border-surface-container-high hover:bg-surface-container transition-colors">
                <button type="button" disabled={disabled} onClick={() => onSelect(exercise)}
                  className="flex-1 min-w-0 p-3 text-left cursor-pointer disabled:opacity-50">
                  <span className="block font-headline text-sm font-semibold text-on-surface">{exercise.name}</span>
                  <span className="block text-[11px] text-outline mt-0.5">
                    <span className="font-bold text-primary-container">{vocabLabel(exercise.muscle_group)}</span>
                    {` · ${vocabLabel(exercise.equipment)}`}
                    {exercise.target_muscle && ` · ${exercise.target_muscle}`}
                    {exercise.user_id && <span className="text-secondary"> · Yours</span>}
                  </span>
                </button>
                <button type="button" aria-pressed={favourite} aria-label={`Favourite: ${exercise.name}`}
                  disabled={!favourites.data || (setFavourite.isPending && setFavourite.variables.id === exercise.id)}
                  onClick={() => setFavourite.mutate({ id: exercise.id, favourite: !favourite })}
                  className={`${iconButton} ${favourite ? 'text-primary-container' : ''}`}>
                  <Icon name="star" filled={favourite} />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {creating && (
        <ExerciseFormDialog
          initialName={shown.length === 0 ? search : ''}
          onClose={() => setCreating(false)}
          onDone={(exercise) => {
            setCreating(false);
            onSelect(exercise);
          }}
        />
      )}
    </div>
  );
};
