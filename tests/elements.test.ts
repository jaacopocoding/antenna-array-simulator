import { describe, expect, it } from 'vitest';
import { ELEMENTS, halfWaveDipole, hertzianDipole, isotropic, orientElement } from '../src/physics/elements';

describe('isotropico', () => {
  it('vale 1 in ogni direzione', () => {
    expect(isotropic(0, 0)).toBe(1);
    expect(isotropic(1.2, 4)).toBe(1);
  });
});

describe('dipolo hertziano: |E| ∝ sin θ', () => {
  it('massimo a θ = 90°, zero sull asse', () => {
    expect(hertzianDipole(Math.PI / 2, 0)).toBeCloseTo(1, 12);
    expect(hertzianDipole(0, 0)).toBeCloseTo(0, 12);
    expect(hertzianDipole(Math.PI, 0)).toBeCloseTo(0, 12);
  });

  it('a θ = 30° vale 0.5 e non dipende da φ', () => {
    expect(hertzianDipole(Math.PI / 6, 0)).toBeCloseTo(0.5, 12);
    expect(hertzianDipole(Math.PI / 6, 2)).toBeCloseTo(0.5, 12);
  });
});

describe('dipolo λ/2: |E| ∝ cos(π/2·cos θ) / sin θ', () => {
  it('massimo normalizzato a 1 a θ = 90°', () => {
    expect(halfWaveDipole(Math.PI / 2, 0)).toBeCloseTo(1, 12);
  });

  it('sull asse vale 0 senza NaN', () => {
    expect(halfWaveDipole(0, 0)).toBe(0);
    expect(halfWaveDipole(Math.PI, 0)).toBe(0);
    expect(Number.isNaN(halfWaveDipole(1e-12, 0))).toBe(false);
  });

  it('a θ = 60°: cos(π/4)/sin(π/3) ≈ 0.8165', () => {
    expect(halfWaveDipole(Math.PI / 3, 0)).toBeCloseTo(Math.SQRT1_2 / (Math.sqrt(3) / 2), 12);
  });

  it('è più direttivo del hertziano fuori dal massimo', () => {
    expect(halfWaveDipole(Math.PI / 4, 0)).toBeLessThan(hertzianDipole(Math.PI / 4, 0));
  });
});

describe('catalogo elementi', () => {
  it('espone i tre elementi disponibili', () => {
    expect(Object.keys(ELEMENTS).sort()).toEqual(['halfWave', 'hertzian', 'isotropic']);
  });
});

describe('orientamento dell elemento', () => {
  it('dipolo lungo x: zero su ±x, massimo su z e su y', () => {
    const p = orientElement(hertzianDipole, 'x');
    expect(p(Math.PI / 2, 0)).toBeCloseTo(0, 12);
    expect(p(0, 0)).toBeCloseTo(1, 12);
    expect(p(Math.PI / 2, Math.PI / 2)).toBeCloseTo(1, 12);
  });

  it('dipolo λ/2 lungo y: zero su ±y, massimo su z', () => {
    const p = orientElement(halfWaveDipole, 'y');
    expect(p(Math.PI / 2, Math.PI / 2)).toBeCloseTo(0, 12);
    expect(p(0, 0)).toBeCloseTo(1, 12);
  });

  it('lungo z resta identico', () => {
    const p = orientElement(halfWaveDipole, 'z');
    expect(p(1.1, 2.3)).toBeCloseTo(halfWaveDipole(1.1, 2.3), 12);
  });
});
