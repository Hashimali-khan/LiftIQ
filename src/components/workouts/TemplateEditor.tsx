import React, { useState } from 'react';
import { useSaveTemplate } from '../../hooks/useTemplates';
import { errorMessage } from '../../lib/errors';
import { MAX_TARGET_SETS } from '../../lib/templateService';
import type { WorkoutTemplate } from '../../types/workout';
import { ExercisePicker } from '../exercises/ExercisePicker';
import { Field, inputClass, Notice } from '../form';
import { Icon, iconButton, mainButton, Modal, plainButton } from '../ui';

interface Item {
  key: string;
  exercise_id: string;
  name: string;
  target_sets: number;
}

/** Creates a routine, or renames and changes an existing one. Saved as a whole or not at all. */
export const TemplateEditor: React.FC<{ template?: WorkoutTemplate; onClose: () => void }> = ({ template, onClose }) => {
  const save = useSaveTemplate();
  const [id] = useState(() => template?.id ?? crypto.randomUUID());
  const [name, setName] = useState(template?.name ?? '');
  const [items, setItems] = useState<Item[]>(() => (template?.exercises ?? []).map((item) => ({
    key: crypto.randomUUID(), exercise_id: item.exercise_id, name: item.exercise.name, target_sets: item.target_sets,
  })));
  const [problem, setProblem] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);

  const changeSets = (key: string, by: number) =>
    setItems((prev) => prev.map((item) => (item.key === key
      ? { ...item, target_sets: Math.min(MAX_TARGET_SETS, Math.max(1, item.target_sets + by)) }
      : item)));
  const moveUp = (index: number) =>
    setItems((prev) => prev.map((item, i) => (i === index - 1 ? prev[index] : i === index ? prev[index - 1] : item)));

  const submit = () => {
    const invalid = !name.trim() ? 'Enter a name.' : items.length === 0 ? 'Add at least one exercise.' : null;
    setProblem(invalid);
    if (invalid) return;
    save.mutate(
      { id, name: name.trim(), exercises: items.map(({ exercise_id, target_sets }) => ({ exercise_id, target_sets })) },
      { onSuccess: onClose }
    );
  };

  return (
    <Modal title={template ? 'Edit routine' : 'New routine'} onClose={onClose} busy={save.isPending}>
      <Field label="Name">
        {(props) => (
          <input {...props} value={name} maxLength={100} autoComplete="off" placeholder="Push day" className={inputClass}
            onChange={(event) => setName(event.target.value)} />
        )}
      </Field>
      <ul className="space-y-2">
        {items.map((item, index) => (
          <li key={item.key} className="flex flex-wrap items-center justify-end gap-1 p-2 pl-3 rounded-xl bg-surface-container border border-surface-container-high">
            <span className="w-full sm:w-auto sm:flex-1 min-w-0 text-sm font-semibold break-words">{item.name}</span>
            <button type="button" aria-label={`Fewer sets of ${item.name}`} disabled={item.target_sets <= 1} onClick={() => changeSets(item.key, -1)} className={iconButton}><Icon name="remove" /></button>
            <span className="w-12 text-center text-xs tabular-nums">{`${item.target_sets} ${item.target_sets === 1 ? 'set' : 'sets'}`}</span>
            <button type="button" aria-label={`More sets of ${item.name}`} disabled={item.target_sets >= MAX_TARGET_SETS} onClick={() => changeSets(item.key, 1)} className={iconButton}><Icon name="add" /></button>
            <button type="button" aria-label={`Move ${item.name} up`} disabled={index === 0} onClick={() => moveUp(index)} className={iconButton}><Icon name="arrow_upward" /></button>
            <button type="button" aria-label={`Remove ${item.name}`} onClick={() => setItems((prev) => prev.filter((other) => other.key !== item.key))} className={iconButton}><Icon name="close" /></button>
          </li>
        ))}
      </ul>
      <button type="button" onClick={() => setPicking(true)} className={plainButton}><Icon name="add" /> Add exercise</button>
      {(problem || save.isError) && <Notice kind="error">{problem ?? `Not saved. ${errorMessage(save.error)}`}</Notice>}
      <button type="button" disabled={save.isPending} onClick={submit} className={`${mainButton} w-full`}>
        {save.isPending ? 'Saving…' : 'Save routine'}
      </button>

      {picking && (
        <ExercisePicker
          onClose={() => setPicking(false)}
          onPick={(exercise) => {
            setItems((prev) => [...prev, { key: crypto.randomUUID(), exercise_id: exercise.id, name: exercise.name, target_sets: 3 }]);
            setPicking(false);
            setProblem(null);
          }}
        />
      )}
    </Modal>
  );
};
