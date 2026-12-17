import { useNavigate } from 'react-router-dom';
import { errorCode, errorMessage } from '../lib/errors';
import type { WorkoutTemplate } from '../types/workout';
import { useStartWorkout } from './useWorkout';

const defaultName = () => `${new Date().toLocaleDateString(undefined, { weekday: 'long' })} workout`;

/** Starts a workout, from a template or empty (null), and opens the logger. */
export function useBeginWorkout() {
  const navigate = useNavigate();
  const start = useStartWorkout();
  return {
    isPending: start.isPending,
    begin: (template: WorkoutTemplate | null) =>
      start.mutate(
        { name: template?.name ?? defaultName(), templateId: template?.id ?? null },
        { onSuccess: (id) => navigate(`/workouts/${id}`) }
      ),
    problem: !start.isError
      ? null
      : errorCode(start.error) === '23505'
        ? 'You already have a workout in progress. Finish or delete it before you start another.'
        : `Workout not started. ${errorMessage(start.error)}`,
  };
}
