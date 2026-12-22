import { describe, expect, it } from 'vitest';
import { uniformArrayFactor, type LinearArray } from '../src/physics/arrayFactor';
import { hertzianDipole, isotropic } from '../src/physics/elements';
import { planarPattern, type PlanarArray } from '../src/physics/planarArray';
import { fieldAt, fieldOnPlane, linearSources, planarSources, snapshot } from '../src/physics/waveField';

const PI = Math.PI;
const lin = (p: Partial<LinearArray>): LinearArray => ({ N: 5, dOverLambda: 0.5, phase: 0, axis: 'z', ...p });

describe('sorgenti', () => {
  it('lineare: N sorgenti centrate sull asse, fase progressiva n·φ', () => {
    const s = linearSources(lin({ N: 3, dOverLambda: 0.5, phase: 0.4, axis: 'x' }));
    expect(s.map((p) => p.x)).toEqual([-0.5, 0, 0.5]);
    expect(s.every((p) => p.y === 0 && p.z === 0)).toBe(true);
    expect(s.map((p) => p.phase)).toEqual([0, 0.4, 0.8]);
  });

  it('planare: M×N sorgenti nel piano xy', () => {
    const p: PlanarArray = { M: 2, N: 3, dx: 0.5, dy: 0.5, theta0: 0, phi0: 0 };
    const s = planarSources(p);
    expect(s).toHaveLength(6);
    expect(s.every((q) => q.z === 0)).toBe(true);
  });
});

describe('campo di onde sferiche', () => {
  it('una sorgente: |F| = 1/(kR), fase −kR', () => {
    const s = linearSources(lin({ N: 1 }));
    const f = fieldAt(s, isotropic, 0, 0, 3.2);
    expect(Math.hypot(f.re, f.im)).toBeCloseTo(1 / (2 * PI * 3.2), 12);
    const phase = Math.atan2(f.im, f.re);
    const expected = Math.atan2(Math.sin(-2 * PI * 3.2), Math.cos(-2 * PI * 3.2));
    expect(phase).toBeCloseTo(expected, 10);
  });

  it('lontano dall array: kR·|F| tende a N·AF (pattern multiplication, slide Arrays p.23)', () => {
    const a = lin({ N: 6, dOverLambda: 0.5, phase: 1.1, axis: 'z' });
    const s = linearSources(a);
    const R = 2000;
    for (const th of [0.3, 1.0, 1.6, 2.5]) {
      const f = fieldAt(s, isotropic, R * Math.sin(th), 0, R * Math.cos(th));
      const psi = 2 * PI * 0.5 * Math.cos(th) + 1.1;
      expect(2 * PI * R * Math.hypot(f.re, f.im)).toBeCloseTo(6 * uniformArrayFactor(psi, 6), 2);
    }
  });

  it('lontano, planare con dipoli: coincide con planarPattern a meno di M·N', () => {
    const p: PlanarArray = { M: 4, N: 3, dx: 0.5, dy: 0.6, theta0: 0.4, phi0: 0.7 };
    const s = planarSources(p);
    const R = 3000;
    const th = 0.5;
    const ph = 0.9;
    const f = fieldAt(s, hertzianDipole, R * Math.sin(th) * Math.cos(ph), R * Math.sin(th) * Math.sin(ph), R * Math.cos(th));
    expect(2 * PI * R * Math.hypot(f.re, f.im)).toBeCloseTo(12 * planarPattern(hertzianDipole, p)(th, ph), 2);
  });

  it('istantanea: Re{F e^{jωt}} cambia segno dopo mezzo periodo', () => {
    const f = { re: 0.3, im: -0.7 };
    expect(snapshot(f.re, f.im, 0)).toBeCloseTo(0.3, 12);
    expect(snapshot(f.re, f.im, PI)).toBeCloseTo(-0.3, 12);
    expect(snapshot(f.re, f.im, PI / 2)).toBeCloseTo(0.7, 12);
  });

  it('griglia su un piano: dimensioni n×n, simmetrica per array broadside', () => {
    const s = linearSources(lin({ N: 4 }));
    const g = fieldOnPlane(s, isotropic, { u: [1, 0, 0], v: [0, 0, 1] }, 3, 31);
    expect(g.re).toHaveLength(31);
    expect(g.re[0]).toHaveLength(31);
    // simmetria x → −x (colonna j ↔ n−1−j)
    expect(g.re[20]![3]).toBeCloseTo(g.re[20]![27]!, 10);
  });
});
