import React, { useState } from 'react';
import { ExerciseBrowser } from '../components/exercises/ExerciseBrowser';
import { ExerciseDrawer } from '../components/exercises/ExerciseDrawer';
import { Notice } from '../components/form';
import { pageClass } from '../components/ui';
import type { Exercise } from '../types/workout';

export const ExercisesPage: React.FC = () => {
  const [open, setOpen] = useState<Exercise | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  return (
    <div className={pageClass}>
      {message && <Notice kind="success">{message}</Notice>}
      <ExerciseBrowser onSelect={(exercise) => { setMessage(null); setOpen(exercise); }} />
      {open && (
        <ExerciseDrawer
          key={open.id}
          exercise={open}
          onChange={setOpen}
          onDeleted={(text) => { setOpen(null); setMessage(text); }}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
};
