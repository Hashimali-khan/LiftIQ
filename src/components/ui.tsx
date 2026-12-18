import { useMutation } from '@tanstack/react-query';
import React, { useEffect, useId, useRef } from 'react';
import { errorMessage } from '../lib/errors';
import { Notice } from './form';

export const mainButton =
  'inline-flex items-center justify-center gap-2 py-3 px-5 rounded-full bg-gradient-to-r from-primary-container to-secondary font-headline text-xs font-bold uppercase tracking-wider text-surface-container-lowest shadow-[0_0_16px_rgba(249,115,22,0.3)] active:scale-95 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';
export const plainButton =
  'inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-full bg-surface-container hover:bg-surface-container-high border border-surface-container-highest font-headline text-xs font-bold text-on-surface transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';
const dangerButton =
  'inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-full bg-red-700 hover:bg-red-600 font-headline text-xs font-bold text-white transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';
export const iconButton =
  'shrink-0 w-9 h-9 rounded-xl inline-flex items-center justify-center text-outline hover:text-on-surface hover:bg-surface-container-high transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed';
export const cardClass = 'bg-surface-container-low border border-surface-container-high rounded-2xl';
export const pageClass = 'w-full max-w-lg md:max-w-2xl lg:max-w-4xl mx-auto px-4 pt-3 pb-32 space-y-5';

export const Icon: React.FC<{ name: string; className?: string; filled?: boolean }> = ({ name, className = 'text-[18px]', filled }) => (
  <span aria-hidden className={`material-symbols-outlined ${className}`}
    style={filled ? { fontVariationSettings: "'FILL' 1" } : undefined}>
    {name}
  </span>
);

export const Chip: React.FC<{ active: boolean; onClick: () => void; children: React.ReactNode }> = ({ active, onClick, children }) => (
  <button type="button" aria-pressed={active} onClick={onClick}
    className={`px-3 py-1.5 rounded-full font-headline text-xs font-semibold shrink-0 transition-colors cursor-pointer border ${
      active
        ? 'bg-primary-container border-primary-container text-on-primary font-bold'
        : 'bg-surface-container border-surface-container-high text-outline hover:text-on-surface'
    }`}>
    {children}
  </button>
);

export const Loading: React.FC<{ label?: string }> = ({ label = 'Loading…' }) => (
  <p role="status" className="p-6 text-center text-xs text-outline font-headline">{label}</p>
);

export const Empty: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className={`${cardClass} p-6 text-center text-sm text-outline`}>{children}</div>
);

/** A failed load, with a way to try again. */
export const LoadError: React.FC<{ what: string; error: unknown; onRetry: () => unknown }> = ({ what, error, onRetry }) => (
  <div className="space-y-2">
    <Notice kind="error">{`Could not load ${what}. ${errorMessage(error)}`}</Notice>
    <button type="button" onClick={() => void onRetry()} className={plainButton}>Try again</button>
  </div>
);

export const Stat: React.FC<{ label: string; value: React.ReactNode; accent?: boolean }> = ({ label, value, accent }) => (
  <div className="min-w-0">
    <dt className="text-[10px] font-headline text-outline uppercase tracking-wider">{label}</dt>
    <dd className={`font-headline text-base sm:text-lg font-bold tabular-nums truncate ${accent ? 'text-secondary' : 'text-on-surface'}`}>
      {value}
    </dd>
  </div>
);

interface ModalProps {
  title: string;
  onClose: () => void;
  /** While true, the dialog cannot be closed. */
  busy?: boolean;
  children: React.ReactNode;
}

/** Built on <dialog>, which handles focus, Escape and stacking. */
export const Modal: React.FC<ModalProps> = ({ title, onClose, busy = false, children }) => {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      onMouseDown={(event) => {
        if (event.target === ref.current && !busy) onClose();
      }}
      className="m-auto p-0 w-[calc(100%-2rem)] max-w-lg max-h-[88dvh] rounded-3xl bg-surface-container-low border border-surface-container-high text-on-surface shadow-2xl backdrop:bg-black/80 backdrop:backdrop-blur-sm"
    >
      <div className="p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <h2 id={titleId} className="font-headline text-lg font-bold pt-1 min-w-0 break-words">{title}</h2>
          <button type="button" aria-label="Close" disabled={busy} onClick={onClose} className={iconButton}>
            <Icon name="close" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
};

interface ConfirmDialogProps {
  title: string;
  children: React.ReactNode;
  confirmLabel: string;
  /** The dialog closes only after this has succeeded. */
  onConfirm: () => Promise<unknown>;
  onClose: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({ title, children, confirmLabel, onConfirm, onClose }) => {
  const confirm = useMutation({ mutationFn: onConfirm, onSuccess: onClose });
  return (
    <Modal title={title} onClose={onClose} busy={confirm.isPending}>
      <div className="text-sm text-on-surface-variant">{children}</div>
      {confirm.isError && <Notice kind="error">{errorMessage(confirm.error)}</Notice>}
      <div className="flex justify-end gap-2">
        <button type="button" disabled={confirm.isPending} onClick={onClose} className={plainButton}>Cancel</button>
        <button type="button" disabled={confirm.isPending} onClick={() => confirm.mutate()} className={dangerButton}>
          {confirm.isPending ? 'Please wait…' : confirmLabel}
        </button>
      </div>
    </Modal>
  );
};
