import React, { useState } from 'react';
import { useDeleteTemplate, useTemplateRuns, useTemplates } from '../../hooks/useTemplates';
import { formatDay, formatMinutes } from '../../lib/dates';
import { typicalMinutes } from '../../lib/workoutStats';
import { vocabLabel } from '../../types/vocab';
import type { WorkoutTemplate } from '../../types/workout';
import { cardClass, ConfirmDialog, Empty, Icon, iconButton, LoadError, Loading, plainButton } from '../ui';
import { TemplateEditor } from './TemplateEditor';

interface RoutineListProps {
  onStart: (template: WorkoutTemplate) => void;
  starting: boolean;
}

export const RoutineList: React.FC<RoutineListProps> = ({ onStart, starting }) => {
  const templates = useTemplates();
  const runs = useTemplateRuns();
  const deleteTemplate = useDeleteTemplate();
  const [editing, setEditing] = useState<WorkoutTemplate | 'new' | null>(null);
  const [deleting, setDeleting] = useState<WorkoutTemplate | null>(null);

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-headline text-lg font-bold">Routines</h2>
        <button type="button" onClick={() => setEditing('new')} className={plainButton}><Icon name="add" /> New routine</button>
      </div>

      {runs.isError && !runs.data && <LoadError what="when you last did your routines" error={runs.error} onRetry={runs.refetch} />}
      {templates.isPending ? (
        <Loading label="Loading your routines…" />
      ) : !templates.data ? (
        <LoadError what="your routines" error={templates.error} onRetry={templates.refetch} />
      ) : templates.data.length === 0 ? (
        <Empty>No routines yet. Create one, or save a finished workout as a template.</Empty>
      ) : (
        <ul className="grid md:grid-cols-2 gap-3">
          {templates.data.map((template) => {
            const minutes = typicalMinutes(template.id, runs.data ?? []);
            const lastRun = runs.data?.find((run) => run.template_id === template.id);
            const muscles = [...new Set(template.exercises.map((item) => vocabLabel(item.exercise.muscle_group)))];
            const count = template.exercises.length;
            return (
              <li key={template.id} className={`${cardClass} p-4 space-y-3`}>
                <div className="flex items-start gap-1">
                  <div className="flex-1 min-w-0">
                    <h3 className="font-headline text-base font-bold break-words">{template.name}</h3>
                    <p className="text-xs text-outline mt-0.5">{muscles.join(' · ')}</p>
                  </div>
                  <button type="button" aria-label={`Edit ${template.name}`} onClick={() => setEditing(template)} className={iconButton}><Icon name="edit" /></button>
                  <button type="button" aria-label={`Delete ${template.name}`} onClick={() => setDeleting(template)} className={iconButton}><Icon name="delete" /></button>
                </div>
                <div className="flex items-center justify-between gap-2 pt-3 border-t border-surface-container-high">
                  <p className="text-xs text-outline">
                    {[
                      `${count} ${count === 1 ? 'exercise' : 'exercises'}`,
                      minutes !== null && `usually ${formatMinutes(minutes)}`,
                      lastRun && `last ${formatDay(lastRun.started_at)}`,
                    ].filter(Boolean).join(' · ')}
                  </p>
                  <button type="button" disabled={starting} onClick={() => onStart(template)} aria-label={`Start ${template.name}`}
                    className={`${plainButton} shrink-0 text-secondary`}>
                    <Icon name="play_arrow" /> Start
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {editing && <TemplateEditor template={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
      {deleting && (
        <ConfirmDialog title={`Delete “${deleting.name}”?`} confirmLabel="Delete routine" onClose={() => setDeleting(null)}
          onConfirm={() => deleteTemplate.mutateAsync(deleting.id)}>
          Workouts you did with it stay in your history.
        </ConfirmDialog>
      )}
    </section>
  );
};
