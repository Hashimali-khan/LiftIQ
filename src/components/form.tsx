import React, { useId, useState } from 'react';
import {
  cmToFtIn, fromKg, ftInToCm, inputDecimals, parseDecimal, toKg, type WeightUnit,
} from '../lib/units';

export const inputClass =
  'w-full bg-[#0e0e10] border border-[#2a2a2c] focus:border-[#f97316] aria-invalid:border-red-500/60 rounded-xl px-3.5 py-2.5 text-sm text-[#e5e1e4] placeholder-[#555] outline-none transition-colors [color-scheme:dark]';
const labelClass = "font-['Space_Grotesk'] text-[11px] font-bold uppercase tracking-wider text-[#a78b7d]";

interface FieldProps {
  label: string;
  error?: string;
  hint?: string;
  /** Receives the ids that link the control to its label and error message. */
  children: (control: { id: string; 'aria-invalid': boolean; 'aria-describedby': string | undefined }) => React.ReactNode;
}

export const Field: React.FC<FieldProps> = ({ label, error, hint, children }) => {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className={labelClass}>{label}</label>
      {children({ id, 'aria-invalid': Boolean(error), 'aria-describedby': note ? `${id}-note` : undefined })}
      {note && (
        <p id={`${id}-note`} className={`text-xs ${error ? 'text-red-300' : 'text-[#a78b7d]'}`}>{note}</p>
      )}
    </div>
  );
};

interface ChoiceProps<T extends string> {
  label: string;
  options: readonly { value: T; label: string; hint?: string }[];
  value: T | undefined;
  onChange: (value: T) => void;
  error?: string;
  disabled?: boolean;
}

/** A radio group drawn as tiles. */
export function Choice<T extends string>({ label, options, value, onChange, error, disabled }: ChoiceProps<T>) {
  const name = useId();
  return (
    <fieldset disabled={disabled} className="space-y-1.5 disabled:opacity-60">
      <legend className={`${labelClass} mb-1.5`}>{label}</legend>
      <div className="grid grid-cols-2 gap-2">
        {options.map((option) => (
          <label
            key={option.value}
            className="block rounded-xl border border-[#2a2a2c] bg-[#0e0e10] px-3.5 py-2.5 cursor-pointer transition-colors has-checked:border-[#f97316] has-checked:bg-[#f97316]/10 has-focus-visible:ring-2 has-focus-visible:ring-[#94de2d]/50"
          >
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={value === option.value}
              onChange={() => onChange(option.value)}
            />
            <span className="block text-sm font-bold text-[#e5e1e4]">{option.label}</span>
            {option.hint && <span className="block text-xs text-[#a78b7d]">{option.hint}</span>}
          </label>
        ))}
      </div>
      {error && <p className="text-xs text-red-300">{error}</p>}
    </fieldset>
  );
}

interface WeightInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> {
  /** Always kg. The user sees and types their own unit. */
  valueKg: number | null | undefined;
  unit: WeightUnit;
  onChangeKg: (kg: number | null) => void;
}

/**
 * Keeps the typed text as it is and reports kg. The text is only rebuilt when the unit
 * or the value changes from outside, so switching units back and forth never drifts.
 */
export const WeightInput: React.FC<WeightInputProps> = ({ valueKg, unit, onChangeKg, ...input }) => {
  const toText = (kg: number | null | undefined) => (kg == null ? '' : String(fromKg(kg, unit, inputDecimals(unit))));
  const [shown, setShown] = useState({ kg: valueKg ?? null, unit, text: toText(valueKg) });
  let text = shown.text;
  if (shown.unit !== unit || shown.kg !== (valueKg ?? null)) {
    text = toText(valueKg);
    setShown({ kg: valueKg ?? null, unit, text });
  }
  return (
    <input
      {...input}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      value={text}
      onChange={(e) => {
        const next = e.target.value;
        if (!/^\d*[.,]?\d*$/.test(next)) return;
        const typed = parseDecimal(next);
        const kg = typed === null ? null : toKg(typed, unit);
        setShown({ kg, unit, text: next });
        onChangeKg(kg);
      }}
    />
  );
};

interface HeightInputProps {
  id?: string;
  'aria-invalid'?: boolean;
  'aria-describedby'?: string;
  valueCm: number | null | undefined;
  onChangeCm: (cm: number | undefined) => void;
  imperial: boolean;
}

/** Height in cm or ft/in. Always reports cm. */
export const HeightInput: React.FC<HeightInputProps> = ({ valueCm, onChangeCm, imperial, ...control }) => {
  const [inFeet, setInFeet] = useState(imperial);
  const [cmText, setCmText] = useState(valueCm == null ? '' : String(valueCm));
  const initial = valueCm == null ? null : cmToFtIn(valueCm);
  const [feet, setFeet] = useState(initial ? String(initial.feet) : '');
  const [inches, setInches] = useState(initial ? String(initial.inches) : '');

  const changeFeet = (nextFeet: string, nextInches: string) => {
    if (!/^\d*$/.test(nextFeet) || !/^\d*[.,]?\d*$/.test(nextInches)) return;
    const inchValue = nextInches === '' ? 0 : parseDecimal(nextInches);
    setFeet(nextFeet);
    setInches(nextInches);
    const valid = nextFeet !== '' && inchValue !== null && inchValue < 12;
    onChangeCm(valid ? ftInToCm(Number(nextFeet), inchValue) : undefined);
  };

  const toggle = () => {
    // Only the text changes. The stored cm stay exactly as they were.
    if (inFeet) {
      setCmText(valueCm == null ? '' : String(valueCm));
    } else {
      const next = valueCm == null ? null : cmToFtIn(valueCm);
      setFeet(next ? String(next.feet) : '');
      setInches(next ? String(next.inches) : '');
    }
    setInFeet(!inFeet);
  };

  return (
    <div className="flex gap-2">
      {inFeet ? (
        <>
          <input {...control} className={inputClass} inputMode="numeric" placeholder="ft" aria-label="Height, feet"
            value={feet} onChange={(e) => changeFeet(e.target.value, inches)} />
          <input className={inputClass} inputMode="decimal" placeholder="in" aria-label="Height, inches"
            aria-invalid={control['aria-invalid']} value={inches} onChange={(e) => changeFeet(feet, e.target.value)} />
        </>
      ) : (
        <input {...control} className={inputClass} inputMode="decimal" placeholder="175" value={cmText}
          onChange={(e) => {
            if (!/^\d*[.,]?\d*$/.test(e.target.value)) return;
            setCmText(e.target.value);
            onChangeCm(parseDecimal(e.target.value) ?? undefined);
          }} />
      )}
      <button
        type="button"
        onClick={toggle}
        aria-label={inFeet ? 'Enter height in centimetres' : 'Enter height in feet and inches'}
        className="shrink-0 w-16 rounded-xl border border-[#2a2a2c] bg-[#201f22] text-xs font-bold text-[#ffb690] cursor-pointer"
      >
        {inFeet ? 'ft / in' : 'cm'}
      </button>
    </div>
  );
};

/** Puts the unit at the right edge of an input. */
export const WithSuffix: React.FC<{ suffix: string; children: React.ReactNode }> = ({ suffix, children }) => (
  <div className="relative">
    {children}
    <span aria-hidden className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-[#a78b7d] pointer-events-none">
      {suffix}
    </span>
  </div>
);

export const Notice: React.FC<{ kind: 'error' | 'success'; children: React.ReactNode }> = ({ kind, children }) => (
  <div
    role={kind === 'error' ? 'alert' : 'status'}
    className={`p-3 border rounded-xl text-xs flex items-start gap-2 ${
      kind === 'error'
        ? 'bg-red-950/40 border-red-500/40 text-red-200'
        : 'bg-emerald-950/40 border-[#94de2d]/40 text-[#94de2d]'
    }`}
  >
    <span aria-hidden className="material-symbols-outlined text-[16px] mt-0.5">
      {kind === 'error' ? 'error' : 'check_circle'}
    </span>
    <span>{children}</span>
  </div>
);
