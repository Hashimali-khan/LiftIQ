import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { FullScreenMessage, primaryButton } from '../components/FullScreenMessage';
import { mainButton, Modal } from '../components/ui';
import { LiveLogger } from '../components/workout/LiveLogger';
import { SaveTemplateForm } from '../components/workout/SaveTemplateForm';
import { WorkoutDetail } from '../components/workout/WorkoutDetail';
import { WorkoutStats } from '../components/workout/WorkoutStats';
import { useProfile } from '../hooks/useProfile';
import { useWorkout } from '../hooks/useWorkout';
import { errorMessage } from '../lib/errors';
import { summarize } from '../lib/workoutStats';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const NotFound: React.FC = () => (
  <FullScreenMessage title="This workout does not exist.">
    <Link to="/workouts" className={primaryButton}>Back to workouts</Link>
  </FullScreenMessage>
);

/** /workouts/:id shows the logger while the workout is open and its details afterwards. */
export const WorkoutPage: React.FC = () => {
  const { id = '' } = useParams();
  return UUID.test(id) ? <LoadedWorkout key={id} id={id} /> : <NotFound />;
};

const LoadedWorkout: React.FC<{ id: string }> = ({ id }) => {
  const navigate = useNavigate();
  const { unit } = useProfile();
  const { data: workout, isPending, error, refetch } = useWorkout(id);
  const [justFinished, setJustFinished] = useState(false);

  if (isPending) return <FullScreenMessage title="Loading workout…" spinner />;
  if (workout === undefined) {
    return (
      <FullScreenMessage title={`Could not load this workout. ${errorMessage(error)}`}>
        <button type="button" onClick={() => void refetch()} className={primaryButton}>Try again</button>
      </FullScreenMessage>
    );
  }
  if (workout === null) return <NotFound />;
  if (workout.ended_at === null) return <LiveLogger workout={workout} onFinished={() => setJustFinished(true)} />;

  return (
    <>
      <WorkoutDetail workout={workout} />
      {justFinished && (
        <Modal title="Workout saved" onClose={() => setJustFinished(false)}>
          <WorkoutStats summary={summarize(workout)} unit={unit} />
          <SaveTemplateForm workout={workout} />
          <button type="button" onClick={() => navigate('/workouts')} className={`${mainButton} w-full`}>Done</button>
        </Modal>
      )}
    </>
  );
};
