import { describe, expect, it } from 'vitest';
import { arrayPattern, steeringPhase } from '../src/physics/arrayFactor';
import { hertzianDipole, isotropic, orientElement } from '../src/physics/elements';
import { directivity } from '../src/physics/parameters';
import {
  planarGratingLobes,
  planarPattern,
  planarPhases,
  uvPattern,
  type PlanarArray,
} from '../src/physics/planarArray';
import { chebyshevWeights } from '../src/physics/taper';
import { deg2rad, rad2deg } from '../src/physics/units';

const PI = Math.PI;
const planar = (p: Partial<PlanarArray>): PlanarArray => ({
  M: 4,
  N: 4,
  dx: 0.5,
  dy: 0.5,
  theta0: 0,
  phi0: 0,
  ...p,
});

describe('array planare M×N nel piano xy', () => {
  it('1×1 restituisce l elemento', () => {
    const p = planarPattern(hertzianDipole, planar({ M: 1, N: 1 }));
    expect(p(0.8, 0.3)).toBeCloseTo(hertzianDipole(0.8, 0.3), 12);
  });

  it('separabile: AF = AF_x · AF_y (due array lineari lungo x e y)', () => {
    const pl = planar({ M: 5, N: 3, dx: 0.6, dy: 0.4, theta0: deg2rad(20), phi0: deg2rad(30) });
    const { betaX, betaY } = planarPhases(pl);
    const ax = arrayPattern(isotropic, { N: 5, dOverLambda: 0.6, phase: betaX, axis: 'x' });
    const ay = arrayPattern(isotropic, { N: 3, dOverLambda: 0.4, phase: betaY, axis: 'y' });
    const p = planarPattern(isotropic, pl);
    for (const [t, ph] of [
      [0.3, 0.2],
      [1.2, 2.5],
      [2.0, 4.1],
    ] as const) {
      expect(p(t, ph)).toBeCloseTo(ax(t, ph) * ay(t, ph), 10);
    }
  });

  it('fasi: β_x = −kd_x sinθ₀ cosφ₀, coerente con il lineare', () => {
    const pl = planar({ dx: 0.5, theta0: deg2rad(30), phi0: 0 });
    // lungo x: cos α_max = sinθ₀ cosφ₀ = 0.5 → α_max = 60°
    expect(planarPhases(pl).betaX).toBeCloseTo(steeringPhase(0.5, deg2rad(60)), 12);
    expect(planarPhases(pl).betaY).toBeCloseTo(0, 12);
  });

  it('il massimo cade nella direzione di puntamento', () => {
    const pl = planar({ M: 8, N: 8, theta0: deg2rad(30), phi0: deg2rad(45) });
    const r = directivity(planarPattern(isotropic, pl));
    // l'AF è simmetrico rispetto al piano xy: il massimo può essere a θ₀ o 180° − θ₀
    const t = rad2deg(r.thetaMax);
    expect(Math.min(Math.abs(t - 30), Math.abs(t - 150))).toBeLessThan(0.1);
    expect(rad2deg(r.phiMax)).toBeCloseTo(45, 1);
  });

  it('1×N planare ha la stessa direttività del lineare lungo y', () => {
    const lin = directivity(arrayPattern(isotropic, { N: 6, dOverLambda: 0.5, phase: 0, axis: 'y' })).D;
    const pl = directivity(planarPattern(isotropic, planar({ M: 1, N: 6 }))).D;
    expect(pl).toBeCloseTo(lin, 3);
  });

  it('broadside d = λ/2: D tende a 2π·A/λ² (apertura A = M d_x · N d_y, irradia sui due lati)', () => {
    // La stima d'apertura è asintotica: i bordi pesano meno al crescere di M, N.
    const ratio = (n: number) =>
      directivity(planarPattern(isotropic, planar({ M: n, N: n }))).D / (2 * PI * n * 0.5 * n * 0.5);
    const r4 = ratio(4);
    const r10 = ratio(10);
    const r16 = ratio(16);
    expect(r4).toBeLessThan(r10);
    expect(r10).toBeLessThan(r16);
    expect(r16).toBeLessThan(1);
    expect(r16).toBeGreaterThan(0.95);
  });

  it('con dipoli lungo x (es. patch) il broadside resta pieno', () => {
    const el = orientElement(hertzianDipole, 'x');
    const p = planarPattern(el, planar({ M: 6, N: 6 }));
    expect(p(0, 0)).toBeCloseTo(1, 12);
  });

  it('accetta pesi di taper separabili', () => {
    const w = chebyshevWeights(6, 25);
    const p = planarPattern(isotropic, planar({ M: 6, N: 6, wx: w, wy: w }));
    expect(p(0, 0)).toBeCloseTo(1, 12);
  });
});

describe('grating lobe nello spazio u-v', () => {
  it('d = λ/2 broadside: nessun grating lobe', () => {
    expect(planarGratingLobes(planar({}))).toEqual([]);
  });

  it('d_x = λ broadside: grating lobe in u = ±1 (sul bordo del cerchio visibile)', () => {
    const gl = planarGratingLobes(planar({ dx: 1 }));
    expect(gl.length).toBe(2);
    expect(gl.map((g) => Math.round(g.u)).sort()).toEqual([-1, 1]);
  });

  it('d = 0.7λ puntato a θ₀ = 40° lungo x: entra un grating lobe', () => {
    // u₀ = sin40° ≈ 0.643, lobo in u₀ − 1/0.7 ≈ −0.786 (dentro il cerchio)
    const gl = planarGratingLobes(planar({ dx: 0.7, dy: 0.7, theta0: deg2rad(40), phi0: 0 }));
    expect(gl.some((g) => Math.abs(g.u - (Math.sin(deg2rad(40)) - 1 / 0.7)) < 1e-9 && Math.abs(g.v) < 1e-9)).toBe(true);
  });
});

describe('mappa u-v', () => {
  it('vale 1 nella direzione di puntamento e null fuori dal cerchio visibile', () => {
    const pl = planar({ M: 6, N: 6, theta0: deg2rad(25), phi0: deg2rad(60) });
    const u0 = Math.sin(deg2rad(25)) * Math.cos(deg2rad(60));
    const v0 = Math.sin(deg2rad(25)) * Math.sin(deg2rad(60));
    const f = uvPattern(planarPattern(isotropic, pl));
    expect(f(u0, v0)).toBeCloseTo(1, 10);
    expect(f(0.9, 0.9)).toBeNull();
  });
});
