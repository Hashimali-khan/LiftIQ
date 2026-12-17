import { describe, expect, it } from 'vitest';
import { cmToFtIn, formatWeight, fromKg, ftInToCm, inputDecimals, parseDecimal, toKg } from './units';

describe('weight', () => {
  it('converts known values', () => {
    expect(fromKg(100, 'lb')).toBe(220.5);
    expect(toKg(225, 'lb')).toBe(102.06);
    expect(toKg(45, 'lb')).toBe(20.41);
  });

  it('leaves kg alone', () => {
    expect(fromKg(61.25, 'kg', inputDecimals('kg'))).toBe(61.25);
    expect(toKg(61.25, 'kg')).toBe(61.25);
  });

  it('gives back the pounds that were typed after storing them as kg', () => {
    for (let tenths = 0; tenths <= 10_000; tenths++) {
      const lb = tenths / 10;
      expect(fromKg(toKg(lb, 'lb'), 'lb')).toBe(lb);
    }
  });

  it('formats with the unit', () => {
    expect(formatWeight(80, 'kg')).toBe('80 kg');
    expect(formatWeight(80, 'lb')).toBe('176.4 lb');
  });
});

describe('parseDecimal', () => {
  it('reads numbers, including a decimal comma', () => {
    expect(parseDecimal('82.5')).toBe(82.5);
    expect(parseDecimal(' 82,5 ')).toBe(82.5);
    expect(parseDecimal('82.')).toBe(82);
    expect(parseDecimal('.5')).toBe(0.5);
  });

  it('rejects everything else', () => {
    for (const text of ['', '.', '-5', '1e3', '8 2', 'abc', '1.2.3']) expect(parseDecimal(text)).toBeNull();
  });
});

describe('height', () => {
  it('converts known values', () => {
    expect(ftInToCm(5, 11)).toBe(180.34);
    expect(cmToFtIn(180.34)).toEqual({ feet: 5, inches: 11 });
  });

  it('carries into feet instead of showing 12 inches', () => {
    expect(cmToFtIn(182.5)).toEqual({ feet: 6, inches: 0 });
  });

  it('round-trips every whole inch', () => {
    for (let total = 36; total <= 100; total++) {
      const feet = Math.floor(total / 12);
      const inches = total % 12;
      expect(cmToFtIn(ftInToCm(feet, inches))).toEqual({ feet, inches });
    }
  });
});
