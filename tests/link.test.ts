import { describe, expect, it } from 'vitest';
import { friisReceivedDbm, wavelength } from '../src/physics/antennaParams';
import { ELEMENTS } from '../src/physics/elements';
import {
  AXIS_VECTOR,
  dipolePolarization,
  directionalGain,
  elementFactorAlong,
  friisLinkDbm,
  maxRange,
  polarizationLossFactor,
  unitVector,
} from '../src/physics/link';

const close = (a: readonly number[], b: readonly number[]) => a.forEach((x, i) => expect(x).toBeCloseTo(b[i]!, 12));
const X = AXIS_VECTOR.x;
const Y = AXIS_VECTOR.y;
const Z = AXIS_VECTOR.z;
const tilt45yz = unitVector(Math.PI / 4, Math.PI / 2); // asse nel piano yz, a 45° da z

describe('direzioni', () => {
  it('r̂(θ, φ) = (sinθ cosφ, sinθ sinφ, cosθ)', () => {
    close(unitVector(Math.PI / 2, 0), [1, 0, 0]);
    close(unitVector(Math.PI / 2, Math.PI / 2), [0, 1, 0]);
    close(unitVector(0, 1.234), [0, 0, 1]);
  });
});

describe('polarizzazione di un dipolo in campo lontano', () => {
  it('dipolo z visto lungo x: E lungo z (θ̂ = −ẑ a θ = 90°)', () => {
    const e = dipolePolarization(Z, X)!;
    expect(Math.abs(e[2])).toBeCloseTo(1, 12);
  });
  it('lungo il proprio asse il dipolo non irradia: nessuna polarizzazione', () => {
    expect(dipolePolarization(Z, Z)).toBeNull();
  });
  it('è sempre trasversa e unitaria', () => {
    const r = unitVector(1.1, 0.7);
    const e = dipolePolarization(tilt45yz, r)!;
    expect(e[0] * r[0] + e[1] * r[1] + e[2] * r[2]).toBeCloseTo(0, 12);
    expect(Math.hypot(...e)).toBeCloseTo(1, 12);
  });
});

describe('PLF = |ê_t · ê_r|² (Balanis §2.12.2)', () => {
  it('dipoli paralleli: 1; incrociati: 0; ruotati di 45°: 1/2', () => {
    const et = dipolePolarization(Z, X)!;
    expect(polarizationLossFactor(et, dipolePolarization(Z, X)!)).toBeCloseTo(1, 12);
    expect(polarizationLossFactor(et, dipolePolarization(Y, X)!)).toBe(0);
    expect(polarizationLossFactor(et, dipolePolarization(tilt45yz, X)!)).toBeCloseTo(0.5, 12);
  });
});

describe('guadagno in una direzione', () => {
  it('G(θ) = G_max |F(θ)|²/|F|²_max: hertziano a 45° → 1.5 · 1/2 = 0.75', () => {
    expect(directionalGain(1.5, Math.sin(Math.PI / 4), 1)).toBeCloseTo(0.75, 12);
  });
  it('fattore d’elemento lungo una direzione qualsiasi: |F| = sin(angolo dall’asse)', () => {
    const h = ELEMENTS.hertzian.pattern;
    expect(elementFactorAlong(h, Z, X)).toBeCloseTo(1, 12);
    expect(elementFactorAlong(h, tilt45yz, Y)).toBeCloseTo(Math.SQRT1_2, 12);
    expect(elementFactorAlong(h, X, X)).toBeCloseTo(0, 12);
    // simmetrico: il verso della congiungente non conta
    expect(elementFactorAlong(h, tilt45yz, [0, -1, 0])).toBeCloseTo(Math.SQRT1_2, 12);
  });
});

describe('Friis con polarizzazione', () => {
  const lambda = wavelength(2.4e9);
  it('PLF = 1: coincide con la Friis allineata', () => {
    expect(friisLinkDbm(20, 2.15, 2.15, 1, lambda, 1000)).toBeCloseTo(friisReceivedDbm(20, 2.15, 2.15, lambda, 1000), 12);
  });
  it('dipoli λ/2 a 2.4 GHz, 1 km, ricevitore ruotato di 45°: −3.01 dB in più', () => {
    const aligned = friisLinkDbm(20, 2.15, 2.15, 1, lambda, 1000);
    expect(aligned).toBeCloseTo(-75.75, 1);
    expect(friisLinkDbm(20, 2.15, 2.15, 0.5, lambda, 1000) - aligned).toBeCloseTo(-3.0103, 4);
  });
  it('incrociati: nessun segnale', () => {
    expect(friisLinkDbm(20, 2.15, 2.15, 0, lambda, 1000)).toBe(-Infinity);
  });
});

describe('portata massima: Friis invertita', () => {
  const lambda = wavelength(2.4e9);
  it('a R_max la potenza ricevuta è proprio la sensibilità', () => {
    const R = maxRange(20, 2.15, 2.15, 1, lambda, -90);
    expect(friisLinkDbm(20, 2.15, 2.15, 1, lambda, R)).toBeCloseTo(-90, 10);
  });
  it('dipoli λ/2 a 2.4 GHz, P_t = 20 dBm, P_min = −90 dBm: ≈ 5.16 km (14.25 dB oltre 1 km)', () => {
    expect(maxRange(20, 2.15, 2.15, 1, lambda, -90) / 1000).toBeCloseTo(5.16, 2);
  });
  it('6 dB di margine in più raddoppiano la portata (−20 dB/decade)', () => {
    const r1 = maxRange(20, 0, 0, 1, lambda, -90);
    expect(maxRange(26.0206, 0, 0, 1, lambda, -90) / r1).toBeCloseTo(2, 4);
  });
  it('polarizzazioni ortogonali: portata nulla', () => {
    expect(maxRange(20, 2.15, 2.15, 0, lambda, -90)).toBe(0);
  });
});
