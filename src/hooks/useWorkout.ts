import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  addWorkoutExercise, deleteSet, deleteWorkout, fetchActiveWorkout, fetchExerciseSessions, fetchLastSets,
  fetchWorkout, finishWorkout, logSet, removeWorkoutExercise, reorderWorkoutExercises, saveExerciseNotes, startWorkout,
} from '../lib/workoutService';
import type { LoggedSet, SetValues, Workout, WorkoutExercise } from '../types/workout';
import { statsKey } from './useStats';
import { useUserId } from './useUserId';

const allKey = (userId: string) => ['workouts', userId] as const;
const detailKey = (userId: string, id: string) => [...allKey(userId), 'detail', id] as const;

/** Null if the workout does not exist or belongs to someone else. */
export function useWorkout(id: string) {
  const userId = useUserId();
  return useQuery({
    queryKey: detailKey(userId, id),
    enabled: userId !== '',
    queryFn: () => fetchWorkout(userId, id),
  });
}

/** The workout in progress, or null. */
export function useActiveWorkout() {
  const userId = useUserId();
  return useQuery({
    queryKey: [...allKey(userId), 'active'],
    enabled: userId !== '',
    queryFn: () => fetchActiveWorkout(userId),
  });
}

/** The sets used to pre-fill the logger. */
export function useLastSets(exerciseId: string) {
  const userId = useUserId();
  return useQuery({
    queryKey: [...allKey(userId), 'last', exerciseId],
    enabled: userId !== '',
    queryFn: () => fetchLastSets(exerciseId),
  });
}

export function useExerciseSessions(exerciseId: string) {
  const userId = useUserId();
  return useQuery({
    queryKey: [...allKey(userId), 'exercise', exerciseId],
    enabled: userId !== '',
    queryFn: () => fetchExerciseSessions(userId, exerciseId),
  });
}

export function useStartWorkout() {
  const userId = useUserId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ name, templateId }: { name: string; templateId: string | null }) => startWorkout(name, templateId),
    // Also after an error: the answer may have been lost, or a workout may already be open.
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: allKey(userId) });
      void queryClient.invalidateQueries({ queryKey: statsKey(userId) });
    },
  });
}

/**
 * One write to a workout. The screen changes only after the database has confirmed it: `apply`
 * puts the confirmed result into the cached workout. After an error the workout is loaded
 * again, because the write may have succeeded and only the answer was lost.
 */
function useWorkoutWrite<Input, Result>(
  workoutId: string,
  write: (input: Input) => Promise<Result>,
  apply: (workout: Workout, input: Input, result: Result) => Workout
) {
  const userId = useUserId();
  const queryClient = useQueryClient();
  const queryKey = detailKey(userId, workoutId);
  return useMutation({
    mutationKey: ['workout-write', workoutId],
    mutationFn: write,
    onSuccess: async (result, input) => {
      // A refetch that started before the write would bring the old state back.
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<Workout | null>(queryKey, (workout) => workout && apply(workout, input, result));
      // Lists and pre-fill values load again the next time they are shown.
      await queryClient.invalidateQueries({ queryKey: allKey(userId), refetchType: 'none' });
      await queryClient.invalidateQueries({ queryKey: statsKey(userId), refetchType: 'none' });
    },
    onError: () => {
      void queryClient.invalidateQueries({ queryKey });
      void queryClient.invalidateQueries({ queryKey: statsKey(userId), refetchType: 'none' });
    },
  });
}

/** True while any change to this workout is being saved. */
export const useIsSaving = (workoutId: string) =>
  useIsMutating({ mutationKey: ['workout-write', workoutId] }) > 0;

const updateExercise = (workout: Workout, id: string, change: (exercise: WorkoutExercise) => WorkoutExercise): Workout => ({
  ...workout,
  exercises: workout.exercises.map((exercise) => (exercise.id === id ? change(exercise) : exercise)),
});

export function useLogSet(workoutId: string) {
  const userId = useUserId();
  return useWorkoutWrite(
    workoutId,
    ({ exerciseRowId, set }: { exerciseRowId: string; set: SetValues & { id: string; set_number: number } }) =>
      logSet(userId, exerciseRowId, set),
    (workout, { exerciseRowId }, saved: LoggedSet) =>
      updateExercise(workout, exerciseRowId, (exercise) => ({
        ...exercise,
        sets: [...exercise.sets.filter((set) => set.id !== saved.id), saved].sort((a, b) => a.set_number - b.set_number),
      }))
  );
}

export function useDeleteSet(workoutId: string) {
  const userId = useUserId();
  return useWorkoutWrite(
    workoutId,
    ({ setId }: { exerciseRowId: string; setId: string }) => deleteSet(userId, setId),
    (workout, { exerciseRowId, setId }) =>
      updateExercise(workout, exerciseRowId, (exercise) => ({
        ...exercise,
        sets: exercise.sets.filter((set) => set.id !== setId),
      }))
  );
}

export function useAddExercise(workout: Workout) {
  const userId = useUserId();
  return useWorkoutWrite(
    workout.id,
    (exerciseId: string) => {
      const position = Math.max(-1, ...workout.exercises.map((exercise) => exercise.position)) + 1;
      return addWorkoutExercise(userId, workout.id, exerciseId, position);
    },
    (current, _input, added) => ({ ...current, exercises: [...current.exercises, added] })
  );
}

export function useRemoveExercise(workoutId: string) {
  const userId = useUserId();
  return useWorkoutWrite(
    workoutId,
    (id: string) => removeWorkoutExercise(userId, id),
    (workout, id) => ({ ...workout, exercises: workout.exercises.filter((exercise) => exercise.id !== id) })
  );
}

export function useReorderExercises(workoutId: string) {
  return useWorkoutWrite(
    workoutId,
    (ids: string[]) => reorderWorkoutExercises(workoutId, ids),
    (workout, ids) => ({
      ...workout,
      exercises: workout.exercises
        .map((exercise) => ({ ...exercise, position: ids.indexOf(exercise.id) }))
        .sort((a, b) => a.position - b.position),
    })
  );
}

export function useSaveNotes(workoutId: string) {
  const userId = useUserId();
  return useWorkoutWrite(
    workoutId,
    ({ id, notes }: { id: string; notes: string }) => saveExerciseNotes(userId, id, notes),
    (workout, { id }, notes) => updateExercise(workout, id, (exercise) => ({ ...exercise, notes }))
  );
}

export function useFinishWorkout(workoutId: string) {
  return useWorkoutWrite(
    workoutId,
    () => finishWorkout(workoutId),
    (workout, _input: void, endedAt) => ({ ...workout, ended_at: endedAt })
  );
}

export function useDeleteWorkout(workoutId: string) {
  const userId = useUserId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['workout-write', workoutId],
    mutationFn: () => deleteWorkout(userId, workoutId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: allKey(userId), refetchType: 'none' });
      await queryClient.invalidateQueries({ queryKey: statsKey(userId), refetchType: 'none' });
    },
  });
}
