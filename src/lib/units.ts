// Weights are always STORED in kg. Convert only when showing or reading input.

export type WeightUnit = 'kg' | 'lb';

const LB_PER_KG = 2.2046226218;

const round = (value: number, decimals: number) => {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
};

/** kg -> the user's unit, rounded for display. */
export function fromKg(kg: number, unit: WeightUnit, decimals = 1): number {
  return round(unit === 'lb' ? kg * LB_PER_KG : kg, decimals);
}

/** A value typed in the user's unit -> kg, at the database's 2-decimal precision. */
export function toKg(value: number, unit: WeightUnit): number {
  return round(unit === 'lb' ? value / LB_PER_KG : value, 2);
}

export function formatWeight(kg: number, unit: WeightUnit, decimals = 1): string {
  return `${fromKg(kg, unit, decimals).toLocaleString()} ${unit}`;
}

/** A difference, always with its sign: '+1.2 kg', '−0.5 kg', '0 kg'. */
export function formatWeightChange(kg: number, unit: WeightUnit, decimals = 1): string {
  const value = fromKg(kg, unit, decimals);
  return `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value).toLocaleString()} ${unit}`;
}

/** Most decimals worth showing in an input. Plates come in 1.25 kg steps, so kg needs two. */
export const inputDecimals = (unit: WeightUnit) => (unit === 'kg' ? 2 : 1);

/** Reads a typed number. Accepts a decimal comma. Null when empty or not a number. */
export function parseDecimal(text: string): number | null {
  const value = text.trim().replace(',', '.');
  return /^(\d+\.?\d*|\.\d+)$/.test(value) ? Number(value) : null;
}

// Height is always STORED in cm.

const CM_PER_INCH = 2.54;

/** cm -> feet and whole inches. Rounds before splitting, so 182.5 cm is 6'0", never 5'12". */
export function cmToFtIn(cm: number): { feet: number; inches: number } {
  const total = Math.round(cm / CM_PER_INCH);
  return { feet: Math.floor(total / 12), inches: total % 12 };
}

export function ftInToCm(feet: number, inches: number): number {
  return round((feet * 12 + inches) * CM_PER_INCH, 2);
}
