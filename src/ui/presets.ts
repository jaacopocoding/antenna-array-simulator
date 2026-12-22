// Configurazioni pronte: i casi classici e qualche esempio per la parte planare e il taper.
import type { AppState } from './controls/controls';

export const DEFAULT_STATE: AppState = {
  element: 'isotropic',
  elementAxis: 'z',
  hertzLOverLambda: 0.05,
  mode: 'linear',
  linear: { N: 5, dOverLambda: 0.5, axis: 'z', alphaMaxDeg: 90 },
  planar: { M: 8, N: 8, dx: 0.5, dy: 0.5, theta0Deg: 0, phi0Deg: 0 },
  taper: { kind: 'uniform', sllDb: 30 },
  link: {
    fMHz: 2400,
    distance: 1000,
    PtDbm: 20,
    PminDbm: -90,
    GrDbi: 2.15,
    etaRad: 1,
    aim: 'max',
    thetaRDeg: 90,
    phiRDeg: 0,
    rx: 'custom',
    rxThetaDeg: 0,
    rxPhiDeg: 0,
  },
  scale: 'linear',
  rangeDb: 30,
};

export interface Preset {
  id: string;
  label: string;
  /** Cosa guardare. */
  note: string;
  apply: (s: AppState) => void;
}

const uniform = (s: AppState) => (s.taper.kind = 'uniform');

export const PRESETS: Preset[] = [
  {
    id: 'halfwave',
    label: 'Isolated λ/2 dipole',
    note: 'D ≈ 1.64 (2.15 dBi), HPBW ≈ 78°, R_rad ≈ 73 Ω.',
    apply: (s) => {
      s.element = 'halfWave';
      s.elementAxis = 'z';
      s.mode = 'none';
    },
  },
  {
    id: 'hertzian',
    label: 'Hertzian dipole',
    note: 'D = 1.5, HPBW = 90°, R_rad = 80π²(L/λ)²: very small, hence difficult to match.',
    apply: (s) => {
      s.element = 'hertzian';
      s.elementAxis = 'z';
      s.mode = 'none';
    },
  },
  {
    id: 'bs-08',
    label: 'Broadside, N = 5, d = 0.8λ',
    note: 'At the grating-lobe limit: d/λ ≤ 1 − 1/N = 0.8.',
    apply: (s) => {
      s.element = 'isotropic';
      s.mode = 'linear';
      s.linear = { N: 5, dOverLambda: 0.8, axis: 'z', alphaMaxDeg: 90 };
      uniform(s);
    },
  },
  {
    id: 'bs-1',
    label: 'Broadside, d = λ (grating lobes)',
    note: 'The grating lobes at ψ = ±2π enter the visible range along the array axis.',
    apply: (s) => {
      s.element = 'isotropic';
      s.mode = 'linear';
      s.linear = { N: 5, dOverLambda: 1, axis: 'z', alphaMaxDeg: 90 };
      uniform(s);
    },
  },
  {
    id: 'ef',
    label: 'End-fire, N = 10, d = λ/4',
    note: 'D_AF ≈ 4N·d/λ = 10.',
    apply: (s) => {
      s.element = 'isotropic';
      s.mode = 'linear';
      s.linear = { N: 10, dOverLambda: 0.25, axis: 'z', alphaMaxDeg: 0 };
      uniform(s);
    },
  },
  {
    id: 'collinear',
    label: 'Collinear: 8 λ/2 dipoles along z',
    note: 'Elements and array share the same axis: the beam is omnidirectional in φ and narrow in θ.',
    apply: (s) => {
      s.element = 'halfWave';
      s.elementAxis = 'z';
      s.mode = 'linear';
      s.linear = { N: 8, dOverLambda: 0.5, axis: 'z', alphaMaxDeg: 90 };
      uniform(s);
    },
  },
  {
    id: 'cheb',
    label: 'Chebyshev, N = 10, −30 dB',
    note: 'All sidelobes at −30 dB, with a wider beam than the uniform array.',
    apply: (s) => {
      s.element = 'isotropic';
      s.mode = 'linear';
      s.linear = { N: 10, dOverLambda: 0.5, axis: 'z', alphaMaxDeg: 90 };
      s.taper = { kind: 'chebyshev', sllDb: 30 };
    },
  },
  {
    id: 'planar-steer',
    label: 'Planar 8×8, steered to (30°, 45°)',
    note: 'The array factor directivity decreases approximately as cos θ₀ with respect to broadside.',
    apply: (s) => {
      s.element = 'halfWave';
      s.elementAxis = 'x';
      s.mode = 'planar';
      s.planar = { M: 8, N: 8, dx: 0.5, dy: 0.5, theta0Deg: 30, phi0Deg: 45 };
      uniform(s);
    },
  },
  {
    id: 'planar-cheb',
    label: 'Planar 10×10, Chebyshev −30 dB',
    note: 'In the u-v map (dB scale) the sidelobes along the principal axes drop to −30 dB.',
    apply: (s) => {
      s.element = 'isotropic';
      s.mode = 'planar';
      s.planar = { M: 10, N: 10, dx: 0.5, dy: 0.5, theta0Deg: 0, phi0Deg: 0 };
      s.taper = { kind: 'chebyshev', sllDb: 30 };
      s.scale = 'db';
    },
  },
  {
    id: 'planar-gl',
    label: 'Planar, d = 0.7λ (grating lobe)',
    note: 'The replica of the main lobe at u₀ − 1/d_x enters the visible circle.',
    apply: (s) => {
      s.element = 'isotropic';
      s.mode = 'planar';
      s.planar = { M: 8, N: 8, dx: 0.7, dy: 0.7, theta0Deg: 40, phi0Deg: 0 };
      uniform(s);
      s.scale = 'db';
    },
  },
  {
    id: 'friis-45',
    label: 'Friis: receiver rotated by 45°',
    note: 'Receiver located along x, with its axis tilted by 45° in the yz plane: PLF = cos²45° = 1/2, i.e. −3.01 dB. P_r ≈ −78.8 dBm.',
    apply: (s) => {
      s.element = 'halfWave';
      s.elementAxis = 'z';
      s.mode = 'none';
      s.link = { ...s.link, fMHz: 2400, distance: 1000, PtDbm: 20, etaRad: 1, aim: 'manual', thetaRDeg: 90, phiRDeg: 0, rx: 'halfWave', rxThetaDeg: 45, rxPhiDeg: 90 };
    },
  },
  {
    id: 'friis-cross',
    label: 'Friis: crossed λ/2 dipoles',
    note: 'The link direction is at the maximum of both patterns, but the polarizations are orthogonal: PLF = 0, no received power.',
    apply: (s) => {
      s.element = 'halfWave';
      s.elementAxis = 'z';
      s.mode = 'none';
      s.link = { ...s.link, fMHz: 2400, distance: 1000, PtDbm: 20, etaRad: 1, aim: 'manual', thetaRDeg: 90, phiRDeg: 0, rx: 'halfWave', rxThetaDeg: 90, rxPhiDeg: 90 };
    },
  },
];

/** Stato del preset: parte dallo stato attuale (collegamento e dinamica restano) e applica le modifiche. */
export function applyPreset(current: AppState, id: string): AppState {
  const p = PRESETS.find((x) => x.id === id);
  const s = structuredClone(current);
  if (!p) return s;
  s.scale = 'linear';
  p.apply(s);
  return s;
}
