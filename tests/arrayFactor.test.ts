import { describe, expect, it } from 'vitest';
import {
  afBeamwidths,
  arrayPattern,
  broadsideDirectivityApprox,
  broadsideFirstNull,
  cosAlpha,
  endfireDirectivityApprox,
  gratingLobeLimit,
  gratingLobes,
  mainBeamAlpha,
  psiHalfPower,
  psiOf,
  steeringPhase,
  uniformArrayFactor,
  visibleRange,
  type LinearArray,
} from '../src/physics/arrayFactor';
import { hertzianDipole, isotropic } from '../src/physics/elements';
import { directivity } from '../src/physics/parameters';
import { binomialWeights, chebyshevWeights } from '../src/physics/taper';
import { deg2rad, rad2deg } from '../src/physics/units';

const PI = Math.PI;
const arr = (p: Partial<LinearArray>): LinearArray => ({ N: 5, dOverLambda: 0.5, phase: 0, axis: 'z', ...p });

/** AF calcolato come somma diretta di fasori, per controllare la forma chiusa (slide Arrays p.27). */
function directSum(psi: number, N: number): number {
  let re = 0;
  let im = 0;
  for (let n = 0; n < N; n++) {
    re += Math.cos(n * psi);
    im += Math.sin(n * psi);
  }
  return Math.hypot(re, im) / N;
}

describe('F_N(ψ): array factor uniforme normalizzato (p.28)', () => {
  it('vale 1 a ψ = 0 e in ogni ψ = 2πm', () => {
    expect(uniformArrayFactor(0, 7)).toBe(1);
    expect(uniformArrayFactor(2 * PI, 7)).toBeCloseTo(1, 9);
    expect(uniformArrayFactor(-4 * PI, 7)).toBeCloseTo(1, 9);
  });

  it('zeri in ψ = ±m·2π/N', () => {
    for (const m of [1, 2, 3, 4]) {
      expect(uniformArrayFactor((m * 2 * PI) / 5, 5)).toBeCloseTo(0, 12);
      expect(uniformArrayFactor((-m * 2 * PI) / 5, 5)).toBeCloseTo(0, 12);
    }
  });

  it('N = 2: F_2 = |cos(ψ/2)|', () => {
    for (const psi of [0.3, 1.1, 2.5, 4]) expect(uniformArrayFactor(psi, 2)).toBeCloseTo(Math.abs(Math.cos(psi / 2)), 12);
  });

  it('coincide con la somma diretta dei fasori', () => {
    for (const N of [3, 8, 13]) {
      for (const psi of [-5.1, -0.7, 0.01, 1.3, 2.9, 6.1]) {
        expect(uniformArrayFactor(psi, N)).toBeCloseTo(directSum(psi, N), 10);
      }
    }
  });

  it('N = 1: un solo elemento, AF = 1 ovunque', () => {
    expect(uniformArrayFactor(1.234, 1)).toBeCloseTo(1, 12);
  });
});

describe('geometria: cos α = r̂·û (p.24-25)', () => {
  it('asse z: cos α = cos θ', () => {
    expect(cosAlpha(PI / 3, 1, 'z')).toBeCloseTo(0.5, 12);
  });
  it('asse x: cos α = sin θ cos φ', () => {
    expect(cosAlpha(PI / 2, 0, 'x')).toBeCloseTo(1, 12);
    expect(cosAlpha(PI / 2, PI / 2, 'x')).toBeCloseTo(0, 12);
  });
  it('asse y: cos α = sin θ sin φ (esempio della slide p.25)', () => {
    expect(cosAlpha(PI / 2, PI / 2, 'y')).toBeCloseTo(1, 12);
    expect(cosAlpha(PI / 6, PI / 2, 'y')).toBeCloseTo(0.5, 12);
  });
  it('ψ = kd cos α + φ', () => {
    expect(psiOf(0.5, arr({ dOverLambda: 0.5, phase: 0.2 }))).toBeCloseTo(PI * 0.5 + 0.2, 12);
  });
});

describe('puntamento (p.31-33)', () => {
  it('broadside: φ = 0', () => {
    expect(steeringPhase(0.5, PI / 2)).toBeCloseTo(0, 12);
  });
  it('end-fire: φ = −kd', () => {
    expect(steeringPhase(0.25, 0)).toBeCloseTo(-PI / 2, 12);
  });
  it('α_max dalla fase: cos α_max = −φ/(kd)', () => {
    const a = arr({ dOverLambda: 0.5, phase: steeringPhase(0.5, deg2rad(60)) });
    expect(rad2deg(mainBeamAlpha(a)!)).toBeCloseTo(60, 9);
  });
  it('se |φ| > kd il fascio principale non è nel visible range', () => {
    expect(mainBeamAlpha(arr({ dOverLambda: 0.25, phase: 2 }))).toBeNull();
  });
});

describe('visible range e grating lobe (p.35, 41, 45-47)', () => {
  it('visible range = [−kd + φ, kd + φ]', () => {
    const [a, b] = visibleRange(arr({ dOverLambda: 0.8, phase: 0.3 }));
    expect(a).toBeCloseTo(-1.6 * PI + 0.3, 12);
    expect(b).toBeCloseTo(1.6 * PI + 0.3, 12);
  });

  it('N = 5 broadside: d/λ = 0.8 nessun GL, d/λ = 1 GL presente', () => {
    expect(gratingLobes(arr({ dOverLambda: 0.8 }))).toEqual([]);
    expect(gratingLobes(arr({ dOverLambda: 1 })).length).toBe(2);
  });

  it('limite teorico: d/λ ≤ (1 − 1/N)/(1 + |cos α_max|)', () => {
    expect(gratingLobeLimit(5, PI / 2)).toBeCloseTo(0.8, 12);
    expect(gratingLobeLimit(5, 0)).toBeCloseTo(0.4, 12);
    expect(gratingLobeLimit(10, deg2rad(120))).toBeCloseTo(0.9 / 1.5, 12);
  });

  it('end-fire con d/λ = 0.5: il lobo a ψ = −2π entra nel visible range', () => {
    const a = arr({ N: 10, dOverLambda: 0.5, phase: steeringPhase(0.5, 0) });
    expect(gratingLobes(a).length).toBeGreaterThan(0);
  });
});

describe('larghezze del fascio', () => {
  it('broadside: β_FN = asin(λ/(N d)) (p.36)', () => {
    expect(rad2deg(broadsideFirstNull(5, 0.5)!)).toBeCloseTo(rad2deg(Math.asin(0.4)), 9);
    expect(broadsideFirstNull(2, 0.25)).toBeNull();
  });

  it('FNBW numerico in α = 2·β_FN per un broadside', () => {
    const w = afBeamwidths(arr({ N: 5, dOverLambda: 0.5 }));
    expect(rad2deg(w.fnbw!)).toBeCloseTo(2 * rad2deg(Math.asin(0.4)), 1);
  });

  it('ψ_HP / ψ_FN ≈ 0.45 (p.47)', () => {
    for (const N of [5, 10, 20]) {
      const ratio = psiHalfPower(N) / ((2 * PI) / N);
      expect(Math.abs(ratio - 0.45)).toBeLessThan(0.02);
    }
  });

  it('con grating lobe alti quanto il principale misura comunque il lobo principale (N = 5, d/λ = 1)', () => {
    const w = afBeamwidths(arr({ N: 5, dOverLambda: 1 }));
    expect(rad2deg(w.alphaMax)).toBeCloseTo(90, 1);
    // broadside: sin β = ψ/(kd) → HPBW = 2 asin(ψ_HP/2π), FNBW = 2 asin(λ/(N d))
    expect(rad2deg(w.hpbw!)).toBeCloseTo(2 * rad2deg(Math.asin(psiHalfPower(5) / (2 * PI))), 1);
    expect(rad2deg(w.fnbw!)).toBeCloseTo(2 * rad2deg(Math.asin(0.2)), 1);
  });

  it('end-fire: il fascio è un cono attorno all asse, larghezza simmetrica', () => {
    const w = afBeamwidths(arr({ N: 10, dOverLambda: 0.25, phase: steeringPhase(0.25, 0) }));
    expect(w.hpbw).not.toBeNull();
    expect(w.hpbw!).toBeGreaterThan(0);
  });
});

describe('direttività dell array factor (p.38-42)', () => {
  it('broadside N = 10, d = λ/2: D_AF ≈ 2N d/λ = 10', () => {
    const a = arr({ N: 10, dOverLambda: 0.5 });
    const D = directivity(arrayPattern(isotropic, a)).D;
    expect(broadsideDirectivityApprox(10, 0.5)).toBe(10);
    expect(Math.abs(D - 10) / 10).toBeLessThan(0.02);
  });

  it('end-fire N = 10, d = λ/4: D_AF ≈ 4N d/λ = 10', () => {
    const a = arr({ N: 10, dOverLambda: 0.25, phase: steeringPhase(0.25, 0) });
    const D = directivity(arrayPattern(isotropic, a)).D;
    expect(endfireDirectivityApprox(10, 0.25)).toBe(10);
    expect(Math.abs(D - 10) / 10).toBeLessThan(0.05);
  });

  it('asse x o z danno la stessa D_AF (solo rotazione)', () => {
    const z = directivity(arrayPattern(isotropic, arr({ N: 6, dOverLambda: 0.4, axis: 'z' }))).D;
    const x = directivity(arrayPattern(isotropic, arr({ N: 6, dOverLambda: 0.4, axis: 'x' }))).D;
    expect(Math.abs(z - x) / z).toBeLessThan(5e-3);
  });
});

describe('pattern multiplication: |E| = |elemento| · F_N (p.23)', () => {
  it('N = 1 restituisce l elemento', () => {
    const p = arrayPattern(hertzianDipole, arr({ N: 1 }));
    expect(p(PI / 3, 0)).toBeCloseTo(hertzianDipole(PI / 3, 0), 12);
  });

  it('dipolo lungo z, array broadside lungo z: massimo 1 a θ = 90°', () => {
    const p = arrayPattern(hertzianDipole, arr({ N: 8 }));
    expect(p(PI / 2, 0)).toBeCloseTo(1, 12);
  });

  it('dipolo lungo z, array end-fire lungo z: il dipolo spegne la direzione di puntamento', () => {
    const p = arrayPattern(hertzianDipole, arr({ N: 8, dOverLambda: 0.25, phase: steeringPhase(0.25, 0) }));
    expect(p(0, 0)).toBeCloseTo(0, 12);
  });
});

describe('array lineare con taper', () => {
  it('con pesi uniformi espliciti coincide con la forma chiusa', () => {
    const a = arr({ N: 6, dOverLambda: 0.5 });
    const p0 = arrayPattern(isotropic, a);
    const p1 = arrayPattern(isotropic, { ...a, weights: [1, 1, 1, 1, 1, 1] });
    for (const t of [0.3, 1.0, 1.9]) expect(p1(t, 0)).toBeCloseTo(p0(t, 0), 10);
  });

  it('binomiale, d = λ/2: unici nulli sull asse (ψ = ±π), FNBW = 180°', () => {
    const b = afBeamwidths(arr({ N: 10, dOverLambda: 0.5, weights: binomialWeights(10) }));
    expect(rad2deg(b.fnbw!)).toBeCloseTo(180, 1);
  });

  it('il taper allarga il fascio rispetto all uniforme', () => {
    const u = afBeamwidths(arr({ N: 10, dOverLambda: 0.5 }));
    const t = afBeamwidths(arr({ N: 10, dOverLambda: 0.5, weights: chebyshevWeights(10, 30) }));
    expect(t.hpbw!).toBeGreaterThan(u.hpbw!);
  });
});
