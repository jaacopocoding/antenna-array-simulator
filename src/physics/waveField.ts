// Campo istantaneo attorno all'array come somma di onde sferiche, per l'animazione.
// Ogni sorgente irradia (ampiezza · pattern dell'elemento) · e^{−jkR}/(kR) con fase propria:
// lontano dall'array la somma si riduce all'array factor (slide Arrays p.17-23), vicino
// si vedono i fronti d'onda che interferiscono. Niente accoppiamento mutuo (p.17-18).
// Coordinate in lunghezze d'onda: k = 2π.
import type { LinearArray } from './arrayFactor';
import type { Pattern } from './grid';
import { planarAsLinear, type PlanarArray } from './planarArray';

const K = 2 * Math.PI;

export interface Source {
  /** Posizione in λ. */
  x: number;
  y: number;
  z: number;
  /** Ampiezza (peso del taper) e fase di alimentazione [rad]. */
  amp: number;
  phase: number;
}

/** Sorgenti dell'array lineare, centrate nell'origine, con fase progressiva n·φ (p.27). */
export function linearSources(a: LinearArray): Source[] {
  const c = (a.N - 1) / 2;
  return Array.from({ length: a.N }, (_, n) => {
    const t = (n - c) * a.dOverLambda;
    return {
      x: a.axis === 'x' ? t : 0,
      y: a.axis === 'y' ? t : 0,
      z: a.axis === 'z' ? t : 0,
      amp: a.weights?.[n] ?? 1,
      phase: n * a.phase,
    };
  });
}

/** Sorgenti dell'array planare nel piano xy, fase i·β_x + j·β_y. */
export function planarSources(p: PlanarArray): Source[] {
  const { x, y } = planarAsLinear(p);
  const out: Source[] = [];
  for (const sx of linearSources(x)) {
    for (const sy of linearSources(y)) {
      out.push({ x: sx.x, y: sy.y, z: 0, amp: sx.amp * sy.amp, phase: sx.phase + sy.phase });
    }
  }
  return out;
}

/** Sotto questa distanza (in λ) il termine 1/(kR) viene limitato: evita la singolarità sulla sorgente. */
const R_MIN = 0.05;

/** Fasore del campo nel punto (x, y, z): Σ aₙ e^{jαₙ} f(θₙ, φₙ) e^{−jkRₙ} / (kRₙ). */
export function fieldAt(sources: readonly Source[], element: Pattern, x: number, y: number, z: number): { re: number; im: number } {
  let re = 0;
  let im = 0;
  for (const s of sources) {
    const dx = x - s.x;
    const dy = y - s.y;
    const dz = z - s.z;
    const R = Math.max(Math.hypot(dx, dy, dz), R_MIN);
    const f = element(Math.acos(Math.max(-1, Math.min(1, dz / R))), Math.atan2(dy, dx));
    const mag = (s.amp * f) / (K * R);
    const ph = s.phase - K * R;
    re += mag * Math.cos(ph);
    im += mag * Math.sin(ph);
  }
  return { re, im };
}

/**
 * Fasori su una griglia n×n del piano generato dai versori u (colonne) e v (righe),
 * coordinate in [−half, half] λ. Riga i ↔ v, colonna j ↔ u.
 */
export function fieldOnPlane(
  sources: readonly Source[],
  element: Pattern,
  plane: { u: [number, number, number]; v: [number, number, number] },
  half: number,
  n: number,
): { coord: number[]; re: number[][]; im: number[][] } {
  const coord = Array.from({ length: n }, (_, i) => -half + (2 * half * i) / (n - 1));
  const re: number[][] = [];
  const im: number[][] = [];
  for (const b of coord) {
    const rr: number[] = [];
    const ii: number[] = [];
    for (const a of coord) {
      const f = fieldAt(
        sources,
        element,
        a * plane.u[0] + b * plane.v[0],
        a * plane.u[1] + b * plane.v[1],
        a * plane.u[2] + b * plane.v[2],
      );
      rr.push(f.re);
      ii.push(f.im);
    }
    re.push(rr);
    im.push(ii);
  }
  return { coord, re, im };
}

/** Valore istantaneo Re{F e^{jωt}} = Re F cos ωt − Im F sin ωt. */
export const snapshot = (re: number, im: number, wt: number): number => re * Math.cos(wt) - im * Math.sin(wt);
