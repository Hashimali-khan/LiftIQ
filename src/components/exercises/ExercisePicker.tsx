import React from 'react';
import { errorMessage } from '../../lib/errors';
import type { Exercise } from '../../types/workout';
import { Notice } from '../form';
import { Modal } from '../ui';
import { ExerciseBrowser } from './ExerciseBrowser';

interface ExercisePickerProps {
  title?: string;
  onPick: (exercise: Exercise) => void;
  onClose: () => void;
  /** Set these when picking writes to the database. Close the picker only after it succeeded. */
  busy?: boolean;
  error?: unknown;
}

/** Choose one exercise from the library, or create it on the spot. */
export const ExercisePicker: React.FC<ExercisePickerProps> = ({ title = 'Add exercise', onPick, onClose, busy, error }) => (
  <Modal title={title} onClose={onClose} busy={busy}>
    {error != null && <Notice kind="error">{`Not added. ${errorMessage(error)}`}</Notice>}
    <ExerciseBrowser onSelect={onPick} disabled={busy} />
  </Modal>
);
