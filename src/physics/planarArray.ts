// Array planare rettangolare M×N nel piano xy, con eccitazione separabile.
// L'AF è il prodotto di due array lineari, uno lungo x e uno lungo y (pattern multiplication
// applicata due volte, slide Arrays p.23 + p.27); per il puntamento in (θ₀, φ₀) e lo spazio
// u-v seguiamo la formulazione classica (Balanis, Antenna Theory, cap. 6.10).
import { arrayPattern, type LinearArray } from './arrayFactor';
import { isotropic } from './elements';
import type { Pattern } from './grid';

const TWO_PI = 2 * Math.PI;

export interface PlanarArray {
  /** Elementi lungo x. */
  M: number;
  /** Elementi lungo y. */
  N: number;
  /** Passi d_x/λ e d_y/λ. */
  dx: number;
  dy: number;
  /** Direzione di puntamento [rad]. */
  theta0: number;
  phi0: number;
  /** Pesi di taper lungo x e y (assenti = uniforme). */
  wx?: readonly number[];
  wy?: readonly number[];
}

/** Coordinate direzionali u = sinθ cosφ, v = sinθ sinφ del puntamento. */
export function steeringUV(p: PlanarArray): { u0: number; v0: number } {
  return { u0: Math.sin(p.theta0) * Math.cos(p.phi0), v0: Math.sin(p.theta0) * Math.sin(p.phi0) };
}

/**
 * Sfasamenti progressivi lungo x e y per puntare in (θ₀, φ₀):
 *   β_x = −k d_x sinθ₀ cosφ₀,  β_y = −k d_y sinθ₀ sinφ₀
 * È la stessa regola del lineare (φ = −kd cos α_max) con cos α_max = u₀ oppure v₀.
 */
export function planarPhases(p: PlanarArray): { betaX: number; betaY: number } {
  const { u0, v0 } = steeringUV(p);
  return { betaX: -TWO_PI * p.dx * u0, betaY: -TWO_PI * p.dy * v0 };
}

/** I due array lineari equivalenti (lungo x e lungo y). */
export function planarAsLinear(p: PlanarArray): { x: LinearArray; y: LinearArray } {
  const { betaX, betaY } = planarPhases(p);
  return {
    x: { N: p.M, dOverLambda: p.dx, phase: betaX, axis: 'x', ...(p.wx ? { weights: p.wx } : {}) },
    y: { N: p.N, dOverLambda: p.dy, phase: betaY, axis: 'y', ...(p.wy ? { weights: p.wy } : {}) },
  };
}

/** |E| = |elemento| · AF_x(ψ_x) · AF_y(ψ_y). */
export function planarPattern(element: Pattern, p: PlanarArray): Pattern {
  const { x, y } = planarAsLinear(p);
  const fx = arrayPattern(element, x);
  const fy = arrayPattern(isotropic, y);
  return (theta, phi) => fx(theta, phi) * fy(theta, phi);
}

/**
 * Grating lobe nello spazio u-v: l'AF si ripete in (u₀ + p/d_x, v₀ + q/d_y).
 * Sono visibili quelli dentro il cerchio unitario u² + v² ≤ 1 (con (p, q) ≠ (0, 0)).
 */
export function planarGratingLobes(p: PlanarArray): { u: number; v: number }[] {
  const { u0, v0 } = steeringUV(p);
  const out: { u: number; v: number }[] = [];
  const pMax = p.M > 1 ? Math.ceil(2 * p.dx) + 1 : 0;
  const qMax = p.N > 1 ? Math.ceil(2 * p.dy) + 1 : 0;
  for (let i = -pMax; i <= pMax; i++) {
    for (let j = -qMax; j <= qMax; j++) {
      if (i === 0 && j === 0) continue;
      const u = u0 + i / p.dx;
      const v = v0 + j / p.dy;
      if (u * u + v * v <= 1 + 1e-9) out.push({ u, v });
    }
  }
  return out;
}

/**
 * Il pattern visto nello spazio u-v dell'emisfero superiore (z ≥ 0):
 * θ = asin(√(u² + v²)), φ = atan2(v, u). null fuori dal cerchio visibile.
 */
export function uvPattern(pattern: Pattern): (u: number, v: number) => number | null {
  return (u, v) => {
    const r2 = u * u + v * v;
    if (r2 > 1) return null;
    return pattern(Math.asin(Math.sqrt(r2)), Math.atan2(v, u));
  };
}
