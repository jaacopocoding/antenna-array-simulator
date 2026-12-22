// Collegamento tra due antenne in campo lontano: guadagno nella direzione della congiungente
// (non solo nel massimo) e disadattamento di polarizzazione tra polarizzazioni lineari.
// Formulazione classica (Balanis, Antenna Theory, §2.12.2 e §2.17).
import { friisReceivedDbm } from './antennaParams';
import type { Axis, Pattern } from './grid';

export type Vec3 = readonly [number, number, number];

export const AXIS_VECTOR: Record<Axis, Vec3> = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** r̂(θ, φ) = (sinθ cosφ, sinθ sinφ, cosθ). */
export const unitVector = (theta: number, phi: number): Vec3 => [
  Math.sin(theta) * Math.cos(phi),
  Math.sin(theta) * Math.sin(phi),
  Math.cos(theta),
];

/**
 * Polarizzazione del campo lontano di un dipolo lungo û, nella direzione r̂:
 * E ∝ r̂ × (r̂ × û) = −(û − (û·r̂) r̂), cioè la parte di û trasversa a r̂ (per û = ẑ è θ̂).
 * null lungo l'asse del dipolo, dove non irradia.
 */
export function dipolePolarization(u: Vec3, r: Vec3): Vec3 | null {
  const c = dot(u, r);
  const t: Vec3 = [u[0] - c * r[0], u[1] - c * r[1], u[2] - c * r[2]];
  const n = Math.hypot(...t);
  return n < 1e-9 ? null : [t[0] / n, t[1] / n, t[2] / n];
}

/**
 * Fattore di perdita di polarizzazione PLF = |ê_t · ê_r|² = cos²ψ_p (Balanis §2.12.2, polarizzazioni lineari).
 * Sotto 10⁻¹² è rumore di arrotondamento (dipoli ortogonali): vale 0 esatto.
 */
export function polarizationLossFactor(et: Vec3, er: Vec3): number {
  const p = dot(et, er) ** 2;
  return p < 1e-12 ? 0 : p;
}

/** Guadagno in una direzione: G(θ, φ) = G_max |F(θ, φ)|² / |F|²_max (dalla definizione di D, p.38). */
export const directionalGain = (Gmax: number, F: number, Fmax: number): number => (Fmax > 0 ? Gmax * (F / Fmax) ** 2 : 0);

/**
 * |F| di un elemento (pattern scritto per l'asse z) con asse lungo û, nella direzione r̂:
 * conta solo l'angolo tra û e r̂; i dipoli sono simmetrici, quindi il verso di r̂ non conta.
 */
export function elementFactorAlong(pattern: Pattern, u: Vec3, r: Vec3): number {
  const c = Math.min(1, Math.abs(dot(u, r)));
  return pattern(Math.acos(c), 0);
}

/** Friis con polarizzazione: P_r = P_t G_t G_r PLF (λ/4πR)², in dBm (Balanis §2.17). */
export const friisLinkDbm = (PtDbm: number, GtDbi: number, GrDbi: number, plf: number, lambda: number, R: number): number =>
  plf <= 0 ? -Infinity : friisReceivedDbm(PtDbm, GtDbi, GrDbi, lambda, R) + 10 * Math.log10(plf);

/**
 * Portata massima: la distanza a cui P_r scende alla sensibilità P_min (Friis invertita):
 *   R_max = (λ/4π) · 10^((P_t + G_t + G_r + 10 log₁₀ PLF − P_min)/20)
 * 0 se un fattore vale zero.
 */
export function maxRange(PtDbm: number, GtDbi: number, GrDbi: number, plf: number, lambda: number, PminDbm: number): number {
  if (plf <= 0 || !Number.isFinite(GtDbi) || !Number.isFinite(GrDbi)) return 0;
  return (lambda / (4 * Math.PI)) * 10 ** ((PtDbm + GtDbi + GrDbi + 10 * Math.log10(plf) - PminDbm) / 20);
}
