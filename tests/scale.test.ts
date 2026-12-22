import { describe, expect, it } from 'vitest';
import { radialTicks, toRadius } from '../src/ui/plots/scale';

describe('scala del raggio nei grafici', () => {
  it('lineare: il raggio è |E| normalizzato', () => {
    expect(toRadius(0.5, { scale: 'linear', rangeDb: 30 })).toBe(0.5);
  });

  it('dB: 0 dB al bordo, −range al centro, −3 dB a 0.9 con range 30', () => {
    const o = { scale: 'db' as const, rangeDb: 30 };
    expect(toRadius(1, o)).toBeCloseTo(1, 12);
    expect(toRadius(0, o)).toBe(0);
    expect(toRadius(1e-6, o)).toBe(0);
    expect(toRadius(Math.SQRT1_2, o)).toBeCloseTo(0.9, 3);
  });

  it('tick in dB etichettati con valori negativi', () => {
    const t = radialTicks({ scale: 'db', rangeDb: 30 });
    expect(t.text).toEqual(['−30', '−20', '−10', '0 dB']);
    expect(t.vals[0]).toBeCloseTo(0, 12);
    expect(t.vals[3]).toBeCloseTo(1, 12);
  });
});
