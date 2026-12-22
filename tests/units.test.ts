import { describe, expect, it } from 'vitest';
import { deg2rad, fieldToDb, powerToDb, rad2deg } from '../src/physics/units';

describe('units', () => {
  it('converte gradi e radianti', () => {
    expect(deg2rad(180)).toBeCloseTo(Math.PI, 12);
    expect(rad2deg(Math.PI / 2)).toBeCloseTo(90, 12);
  });

  it('dB di potenza: 10·log10', () => {
    expect(powerToDb(1.5)).toBeCloseTo(1.761, 3);
    expect(powerToDb(1)).toBe(0);
  });

  it('dB di campo: 20·log10, con pavimento', () => {
    expect(fieldToDb(Math.SQRT1_2)).toBeCloseTo(-3.0103, 4);
    expect(fieldToDb(0, -40)).toBe(-40);
    expect(fieldToDb(1e-9, -40)).toBe(-40);
  });
});
