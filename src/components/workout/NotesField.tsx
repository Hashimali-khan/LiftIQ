import React from 'react';
import { useSaveNotes } from '../../hooks/useWorkout';
import { errorMessage } from '../../lib/errors';
import { inputClass } from '../form';

interface NotesFieldProps {
  workoutId: string;
  exerciseRowId: string;
  saved: string | null;
  /** Typed text that is not saved yet. */
  draft: string | undefined;
  onDraft: (text: string | null) => void;
}

/** Saves when the field loses focus. Unsaved text is kept in this browser. */
export const NotesField: React.FC<NotesFieldProps> = ({ workoutId, exerciseRowId, saved, draft, onDraft }) => {
  const save = useSaveNotes(workoutId);
  const unsaved = draft !== undefined && draft.trim() !== (saved ?? '');

  const submit = () => {
    if (!unsaved) onDraft(null);
    else if (!save.isPending) save.mutate({ id: exerciseRowId, notes: draft });
  };

  return (
    <div className="space-y-1">
      <textarea aria-label="Notes" placeholder="Notes for this exercise" rows={2} maxLength={500}
        value={draft ?? saved ?? ''}
        onChange={(event) => { save.reset(); onDraft(event.target.value); }}
        onBlur={submit}
        className={inputClass} />
      <p role="status" className="text-xs text-outline min-h-4">
        {save.isPending ? 'Saving…' : save.isError && unsaved ? (
          <span className="text-red-300">{`Notes not saved. ${errorMessage(save.error)} `}</span>
        ) : unsaved ? 'Not saved yet. ' : saved ? 'Notes saved.' : ''}
        {unsaved && !save.isPending && (
          <button type="button" onClick={submit} className="font-bold text-primary underline cursor-pointer">Save notes</button>
        )}
      </p>
    </div>
  );
};
