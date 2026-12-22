// Pattern dei singoli elementi radianti, tutti orientati lungo z.
// Ogni funzione restituisce |E(θ, φ)| in campo lontano, normalizzato a massimo 1.
import { cosAlpha, type Axis, type Pattern } from './grid';

/** Sotto questa soglia di sin θ siamo sull'asse del dipolo. */
const AXIS_EPS = 1e-9;

/** Radiatore isotropico: riferimento ideale, irradia uguale in tutte le direzioni. */
export const isotropic: Pattern = () => 1;

/**
 * Dipolo hertziano (elementare) lungo z: |E| ∝ sin θ.
 * Fonte: formulazione classica, radiazione del dipolo elementare.
 */
export const hertzianDipole: Pattern = (theta) => Math.abs(Math.sin(theta));

/**
 * Dipolo a mezz'onda (L = λ/2) lungo z, con corrente sinusoidale:
 * |E| ∝ cos(π/2 · cos θ) / sin θ, che a θ = 90° vale già 1.
 * Sull'asse il limite è 0: lo imponiamo esplicitamente per evitare 0/0.
 * Fonte: formulazione classica, dipolo di lunghezza finita con kL/2 = π/2.
 */
export const halfWaveDipole: Pattern = (theta) => {
  const s = Math.sin(theta);
  if (Math.abs(s) < AXIS_EPS) return 0;
  return Math.abs(Math.cos((Math.PI / 2) * Math.cos(theta)) / s);
};

/**
 * Ruota un elemento a simmetria cilindrica (definito lungo z) sull'asse indicato:
 * il pattern dipende solo dall'angolo γ tra r̂ e l'asse, cos γ = r̂·â.
 */
export function orientElement(pattern: Pattern, axis: Axis): Pattern {
  if (axis === 'z') return pattern;
  return (theta, phi) => pattern(Math.acos(Math.max(-1, Math.min(1, cosAlpha(theta, phi, axis)))), 0);
}

export type ElementId = 'isotropic' | 'hertzian' | 'halfWave';

export interface ElementInfo {
  id: ElementId;
  label: string;
  formula: string;
  pattern: Pattern;
}

export const ELEMENTS: Record<ElementId, ElementInfo> = {
  isotropic: { id: 'isotropic', label: 'Isotropic', formula: '|E| = 1', pattern: isotropic },
  hertzian: {
    id: 'hertzian',
    label: 'Hertzian dipole',
    formula: '|E| ∝ sin θ',
    pattern: hertzianDipole,
  },
  halfWave: {
    id: 'halfWave',
    label: 'λ/2 dipole',
    formula: '|E| ∝ cos(π/2·cos θ)/sin θ',
    pattern: halfWaveDipole,
  },
};
