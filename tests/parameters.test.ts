import { describe, expect, it } from 'vitest';
import { halfWaveDipole, hertzianDipole, isotropic } from '../src/physics/elements';
import { directivity, ehPlanes, hpbw, planeCut } from '../src/physics/parameters';
import { rad2deg } from '../src/physics/units';

describe('direttività (integrazione numerica sulla sfera)', () => {
  it('isotropico: D = 1 (0 dBi)', () => {
    const r = directivity(isotropic);
    expect(r.D).toBeCloseTo(1, 6);
    expect(r.dBi).toBeCloseTo(0, 5);
  });

  it('dipolo hertziano: D = 1.5 (1.76 dBi)', () => {
    const r = directivity(hertzianDipole);
    expect(r.D).toBeCloseTo(1.5, 3);
    expect(r.dBi).toBeCloseTo(1.76, 2);
    expect(rad2deg(r.thetaMax)).toBeCloseTo(90, 6);
  });

  it('dipolo λ/2: D ≈ 1.64 (2.15 dBi)', () => {
    const r = directivity(halfWaveDipole);
    expect(Math.abs(r.D - 1.641)).toBeLessThan(2e-3);
    expect(r.dBi).toBeCloseTo(2.15, 2);
  });

  it('trova il picco anche se cade tra due nodi della griglia', () => {
    // Fascio gaussiano stretto (σ = 0.3°) centrato fuori griglia.
    const t0 = 0.7123;
    const p0 = 1.0371;
    const sigma = (0.3 * Math.PI) / 180;
    const beam = (t: number, p: number) => Math.exp(-((t - t0) ** 2 + (p - p0) ** 2) / (2 * sigma * sigma));
    const r = directivity(beam);
    expect(Math.abs(r.thetaMax - t0)).toBeLessThan(1e-4);
    expect(Math.abs(r.phiMax - p0)).toBeLessThan(1e-4);
  });

  it('converge: raddoppiando la griglia D cambia meno dello 0.1%', () => {
    const a = directivity(halfWaveDipole, { nTheta: 180, nPhi: 360 }).D;
    const b = directivity(halfWaveDipole, { nTheta: 360, nPhi: 720 }).D;
    expect(Math.abs(a - b) / b).toBeLessThan(1e-3);
  });
});

describe('tagli nei piani principali', () => {
  it('piano E (xz) del hertziano: forma a otto, |E| = |sin χ|', () => {
    const c = planeCut(hertzianDipole, 'xz', 361);
    expect(c.angle).toHaveLength(361);
    expect(c.value[90]).toBeCloseTo(1, 12);
    expect(c.value[270]).toBeCloseTo(1, 12);
    expect(c.value[0]).toBeCloseTo(0, 12);
    expect(c.value[180]).toBeCloseTo(0, 12);
  });

  it('piano yz: θ da +z verso +y, la metà opposta ha φ = 270°', () => {
    const p = (t: number, ph: number) => Math.abs(Math.sin(t) * Math.sin(ph));
    const c = planeCut(p, 'yz', 361);
    expect(c.value[90]).toBeCloseTo(1, 12);
    expect(c.value[270]).toBeCloseTo(1, 12);
    expect(c.value[0]).toBeCloseTo(0, 12);
  });

  it('piani E e H dipendono dall orientamento del dipolo', () => {
    expect(ehPlanes('z')).toEqual({ E: 'xz', H: 'xy' });
    expect(ehPlanes('x')).toEqual({ E: 'xz', H: 'yz' });
    expect(ehPlanes('y')).toEqual({ E: 'yz', H: 'xz' });
  });

  it('piano H (xy) del hertziano: cerchio', () => {
    const c = planeCut(hertzianDipole, 'xy', 361);
    for (const v of c.value) expect(v).toBeCloseTo(1, 12);
  });
});

describe('HPBW', () => {
  it('hertziano, piano E: 90°', () => {
    const w = hpbw(planeCut(hertzianDipole, 'xz', 3601));
    expect(w).not.toBeNull();
    expect(rad2deg(w!)).toBeCloseTo(90, 1);
  });

  it('dipolo λ/2, piano E: ≈ 78°', () => {
    const w = hpbw(planeCut(halfWaveDipole, 'xz', 3601));
    expect(w).not.toBeNull();
    expect(Math.abs(rad2deg(w!) - 78.1)).toBeLessThan(0.3);
  });

  it('piano omnidirezionale: nessun HPBW', () => {
    expect(hpbw(planeCut(hertzianDipole, 'xy', 361))).toBeNull();
    expect(hpbw(planeCut(isotropic, 'xz', 361))).toBeNull();
  });
});
