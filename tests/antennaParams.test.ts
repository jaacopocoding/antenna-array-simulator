import { describe, expect, it } from 'vitest';
import {
  C0,
  ETA0,
  HALF_WAVE_FIELD_CONSTANT,
  dbmToWatt,
  effectiveArea,
  fraunhoferDistance,
  freeSpaceLossDb,
  friisReceivedDbm,
  gain,
  hertzianFieldConstant,
  hertzianRadiationResistance,
  radiationResistance,
  wattToDbm,
  wavelength,
} from '../src/physics/antennaParams';
import { halfWaveDipole, hertzianDipole } from '../src/physics/elements';
import { directivity } from '../src/physics/parameters';

const PI = Math.PI;

describe('costanti e unità', () => {
  it('η₀ = μ₀c ≈ 376.73 Ω (≈ 120π)', () => {
    expect(ETA0).toBeCloseTo(376.73, 2);
    expect(Math.abs(ETA0 - 120 * PI) / ETA0).toBeLessThan(1e-3);
  });

  it('λ = c/f: 300 MHz → ≈ 1 m', () => {
    expect(wavelength(300e6)).toBeCloseTo(C0 / 300e6, 12);
    expect(wavelength(300e6)).toBeCloseTo(0.9993, 4);
  });

  it('dBm ↔ W: 0 dBm = 1 mW, 30 dBm = 1 W', () => {
    expect(dbmToWatt(0)).toBeCloseTo(1e-3, 15);
    expect(dbmToWatt(30)).toBeCloseTo(1, 12);
    expect(wattToDbm(0.5)).toBeCloseTo(26.99, 2);
  });
});

describe('guadagno e area equivalente', () => {
  it('G = η·D', () => {
    expect(gain(0.8, 1.5)).toBeCloseTo(1.2, 12);
  });

  it('A_eq = λ²G/(4π): hertziano 3λ²/(8π) ≈ 0.119 λ², λ/2 ≈ 0.13 λ²', () => {
    expect(effectiveArea(1.5, 1)).toBeCloseTo(3 / (8 * PI), 12);
    expect(effectiveArea(1.6409, 1)).toBeCloseTo(0.1306, 4);
    expect(effectiveArea(1.5, 2)).toBeCloseTo(4 * effectiveArea(1.5, 1), 12);
  });
});

describe('resistenza di radiazione', () => {
  it('hertziano: R_rad = 80π²(L/λ)², L = λ/50 → ≈ 0.316 Ω', () => {
    expect(hertzianRadiationResistance(1 / 50)).toBeCloseTo(0.3158, 4);
  });

  it('dal pattern: R_rad = 4π η₀ C²/D ritrova 80π²(L/λ)² (che usa η₀ = 120π)', () => {
    const D = directivity(hertzianDipole).D;
    const r = radiationResistance(hertzianFieldConstant(0.05), D, 120 * PI);
    expect(r).toBeCloseTo(hertzianRadiationResistance(0.05), 3);
  });

  it('dipolo λ/2: R_rad = η₀/(πD) ≈ 73 Ω', () => {
    const D = directivity(halfWaveDipole).D;
    const r = radiationResistance(HALF_WAVE_FIELD_CONSTANT, D);
    expect(r).toBeCloseTo(73.08, 1);
  });
});

describe('collegamento (Friis)', () => {
  it('attenuazione di spazio libero: 1 km a 2.4 GHz ≈ 100.05 dB', () => {
    expect(freeSpaceLossDb(wavelength(2.4e9), 1000)).toBeCloseTo(100.05, 1);
  });

  it('raddoppiare la distanza costa 6.02 dB', () => {
    const l = wavelength(1e9);
    expect(freeSpaceLossDb(l, 200) - freeSpaceLossDb(l, 100)).toBeCloseTo(6.0206, 4);
  });

  it('P_r = P_t + G_t + G_r − L_fs (in dB)', () => {
    const l = wavelength(2.4e9);
    expect(friisReceivedDbm(20, 2.15, 2.15, l, 1000)).toBeCloseTo(20 + 4.3 - freeSpaceLossDb(l, 1000), 12);
  });

  it('forma lineare: P_r/P_t = G_t G_r (λ/4πR)²', () => {
    const l = 0.1;
    const pr = dbmToWatt(friisReceivedDbm(30, 10 * Math.log10(3), 10 * Math.log10(2), l, 50));
    expect(pr).toBeCloseTo(1 * 3 * 2 * (l / (4 * PI * 50)) ** 2, 12);
  });
});

describe('distanza di campo lontano', () => {
  it('2D²/λ: antenna di 1 m a λ = 0.1 m → 20 m', () => {
    expect(fraunhoferDistance(1, 0.1)).toBeCloseTo(20, 12);
  });
});
