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
