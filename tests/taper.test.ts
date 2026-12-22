import { describe, expect, it } from 'vitest';
import { uniformArrayFactor } from '../src/physics/arrayFactor';
import {
  binomialWeights,
  chebyshevWeights,
  chebyshevX0,
  sidelobeLevelDb,
  taperEfficiency,
  uniformWeights,
  weightedArrayFactor,
} from '../src/physics/taper';

describe('array factor con pesi', () => {
  it('pesi uniformi: coincide con F_N in forma chiusa', () => {
    const w = uniformWeights(7);
    for (const psi of [-2.2, 0, 0.4, 1.7, 3.1]) {
      expect(weightedArrayFactor(psi, w)).toBeCloseTo(uniformArrayFactor(psi, 7), 10);
    }
  });

  it('normalizzato: vale 1 a ψ = 0 per pesi positivi', () => {
    expect(weightedArrayFactor(0, [0.2, 0.7, 1, 0.7, 0.2])).toBeCloseTo(1, 12);
  });
});

describe('pesi binomiali', () => {
  it('coefficienti del triangolo di Tartaglia, normalizzati al massimo', () => {
    expect(binomialWeights(5)).toEqual([1 / 6, 4 / 6, 1, 4 / 6, 1 / 6]);
  });

  it('nessun lobo laterale: AF = |cos(ψ/2)|^(N−1)', () => {
    const w = binomialWeights(6);
    for (const psi of [0.5, 1.5, 2.5]) {
      expect(weightedArrayFactor(psi, w)).toBeCloseTo(Math.abs(Math.cos(psi / 2)) ** 5, 10);
    }
    expect(sidelobeLevelDb(w)).toBeNull();
  });
});

describe('pesi Dolph-Chebyshev', () => {
  it('simmetrici, positivi, massimo 1', () => {
    const w = chebyshevWeights(8, 30);
    expect(Math.max(...w)).toBeCloseTo(1, 12);
    for (let n = 0; n < 8; n++) {
      expect(w[n]!).toBeGreaterThan(0);
      expect(w[n]!).toBeCloseTo(w[7 - n]!, 10);
    }
  });

  it('lobi laterali tutti al livello richiesto (equiripple)', () => {
    for (const [N, sll] of [
      [8, 30],
      [10, 26],
      [15, 40],
    ] as const) {
      expect(sidelobeLevelDb(chebyshevWeights(N, sll))!).toBeCloseTo(-sll, 1);
    }
  });

  it('N = 5, 20 dB: rapporti noti dalla letteratura', () => {
    // Balanis, Antenna Theory, es. 6.9: 1 : 1.6085 : 1.9319 : 1.6085 : 1
    const w = chebyshevWeights(5, 20);
    expect(w[1]! / w[0]!).toBeCloseTo(1.6085, 3);
    expect(w[2]! / w[0]!).toBeCloseTo(1.9319, 3);
  });
});

describe('lobo laterale e efficienza di taper', () => {
  it('uniforme con N grande: SLL ≈ −13.26 dB', () => {
    expect(Math.abs(sidelobeLevelDb(uniformWeights(30))! - -13.26)).toBeLessThan(0.05);
  });

  it('uniforme: efficienza 1, ogni taper la riduce', () => {
    expect(taperEfficiency(uniformWeights(10))).toBeCloseTo(1, 12);
    expect(taperEfficiency(chebyshevWeights(10, 30))).toBeLessThan(1);
    expect(taperEfficiency(binomialWeights(10))).toBeLessThan(taperEfficiency(chebyshevWeights(10, 30)));
  });

  it('x₀ di Chebyshev: N = 5, 20 dB → 1.2933 (Balanis es. 6.9)', () => {
    expect(chebyshevX0(5, 20)).toBeCloseTo(1.2933, 4);
  });
});
