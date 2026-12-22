// Array lineare uniforme equispaziato, con approssimazione di array factor:
// niente accoppiamento tra elementi, campo lontano, elementi identici ed equiorientati.
// Fonte: slide Arrays p.17-23 (approssimazioni) e p.24-47 (array 1D).
import { cosAlpha, linspace, type Axis, type Pattern } from './grid';
import { weightedArrayFactor } from './taper';

export { cosAlpha };

const TWO_PI = 2 * Math.PI;

export type ArrayAxis = Axis;

export interface LinearArray {
  /** Numero di elementi. */
  N: number;
  /** Passo d/λ. */
  dOverLambda: number;
  /** Sfasamento progressivo tra elementi adiacenti φ = ∠Iₙ − ∠Iₙ₋₁ [rad] (p.27). */
  phase: number;
  /** Asse û dell'array. */
  axis: ArrayAxis;
  /** Pesi di ampiezza (taper). Assenti = uniforme, con la forma chiusa di p.28. */
  weights?: readonly number[];
}

/** kd = 2π d/λ */
export const kd = (a: Pick<LinearArray, 'dOverLambda'>): number => TWO_PI * a.dOverLambda;

/** ψ = kd cos α + φ (p.27). */
export const psiOf = (cosA: number, a: LinearArray): number => kd(a) * cosA + a.phase;

/**
 * Array factor uniforme normalizzato (p.28):
 *   F_N(ψ) = (1/N) |sin(Nψ/2) / sin(ψ/2)|
 * In ψ = 2πm il rapporto è 0/0 e il limite vale 1 (lobo principale o grating lobe).
 */
export function uniformArrayFactor(psi: number, N: number): number {
  const s = Math.sin(psi / 2);
  if (Math.abs(s) < 1e-12) return 1;
  return Math.abs(Math.sin((N * psi) / 2) / (N * s));
}

/** Array factor normalizzato dell'array a in ψ: forma chiusa se uniforme, somma pesata se c'è un taper. */
export const afValue = (psi: number, a: LinearArray): number =>
  a.weights ? weightedArrayFactor(psi, a.weights) : uniformArrayFactor(psi, a.N);

/**
 * Pattern multiplication (p.23): |E(θ,φ)| ∝ |elemento(θ,φ)| · F(ψ(θ,φ)).
 * Con elemento isotropico si ottiene l'array factor da solo.
 */
export function arrayPattern(element: Pattern, a: LinearArray): Pattern {
  return (theta, phi) => element(theta, phi) * afValue(psiOf(cosAlpha(theta, phi, a.axis), a), a);
}

/** Fase che punta il massimo in α_max: φ = −kd cos α_max (p.33). */
export const steeringPhase = (dOverLambda: number, alphaMax: number): number =>
  -TWO_PI * dOverLambda * Math.cos(alphaMax);

/**
 * Direzione del lobo principale: cos α_max = −φ/(kd) (p.31).
 * null se |φ| > kd: ψ = 0 cade fuori dal visible range.
 */
export function mainBeamAlpha(a: LinearArray): number | null {
  const c = -a.phase / kd(a);
  if (Math.abs(c) > 1 + 1e-12) return null;
  return Math.acos(Math.max(-1, Math.min(1, c)));
}

/** Visible range: ψ ∈ [−kd + φ, kd + φ] (p.35). */
export function visibleRange(a: LinearArray): [number, number] {
  return [-kd(a) + a.phase, kd(a) + a.phase];
}

/**
 * Grating lobe: massimi di F_N in ψ = 2πm (m ≠ 0) che cadono nel visible range (p.41).
 * Restituisce le loro posizioni in ψ.
 */
export function gratingLobes(a: LinearArray): number[] {
  if (a.N < 2) return [];
  const [v0, v1] = visibleRange(a);
  const eps = 1e-9;
  const out: number[] = [];
  for (let m = Math.ceil((v0 - eps) / TWO_PI); m <= Math.floor((v1 + eps) / TWO_PI); m++) {
    if (m !== 0) out.push(m * TWO_PI);
  }
  return out;
}

/** Limite per evitare grating lobe: d/λ ≤ (1 − 1/N) / (1 + |cos α_max|) (p.45-47). */
export const gratingLobeLimit = (N: number, alphaMax: number): number =>
  (1 - 1 / N) / (1 + Math.abs(Math.cos(alphaMax)));

/** Direttività approssimata di un broadside uniforme: D ≈ 2N d/λ (p.39). */
export const broadsideDirectivityApprox = (N: number, dOverLambda: number): number => 2 * N * dOverLambda;

/** Direttività approssimata di un end-fire uniforme: D ≈ 4N d/λ (p.42). */
export const endfireDirectivityApprox = (N: number, dOverLambda: number): number => 4 * N * dOverLambda;

/**
 * Primo nullo di un broadside, misurato dalla direzione broadside: β_FN = asin(λ/(N d)) (p.36).
 * null se λ/(N d) > 1 (nessun nullo nel visible range).
 */
export function broadsideFirstNull(N: number, dOverLambda: number): number | null {
  const s = 1 / (N * dOverLambda);
  return s > 1 ? null : Math.asin(s);
}

/** ψ_HP: dove F_N scende a 1/√2 (−3 dB) nel lobo principale. Bisezione su (0, 2π/N) (p.47). */
export function psiHalfPower(N: number): number {
  if (N < 2) return NaN;
  let lo = 0;
  let hi = TWO_PI / N;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (uniformArrayFactor(mid, N) > Math.SQRT1_2) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

export interface AfBeamwidths {
  /** Direzione del massimo in α (numerica). */
  alphaMax: number;
  /** Larghezza a −3 dB in α, null se il fascio non scende mai a −3 dB. */
  hpbw: number | null;
  /** Larghezza tra i primi nulli in α, null se non ci sono nulli nel visible range. */
  fnbw: number | null;
}

type Edge = number | 'axis' | null;

/** Soglia sotto cui un minimo locale conta come nullo. */
const NULL_TOL = 0.02;

/**
 * Larghezze del lobo principale dell'AF nella variabile α ∈ [0, π].
 * Se il lobo arriva fino all'asse dell'array (α = 0 o π) diventa un fascio a matita attorno
 * all'asse: la larghezza vale il doppio del semi-angolo dall'asse.
 */
export function afBeamwidths(a: LinearArray, n = 20001): AfBeamwidths {
  const alpha = linspace(0, Math.PI, n);
  const F = alpha.map((al) => afValue(psiOf(Math.cos(al), a), a));
  // Partiamo dal lobo principale (ψ = 0, p.31), non dal massimo globale: un grating lobe
  // ha la stessa ampiezza e il massimo globale potrebbe cadere su di lui.
  const a0 = mainBeamAlpha(a);
  let im = 0;
  if (a0 !== null) {
    im = Math.round((a0 / Math.PI) * (n - 1));
    for (;;) {
      if (im + 1 < n && F[im + 1]! > F[im]!) im++;
      else if (im > 0 && F[im - 1]! > F[im]!) im--;
      else break;
    }
  } else {
    for (let i = 1; i < n; i++) if (F[i]! > F[im]! + 1e-12) im = i;
  }
  const level = F[im]! / Math.SQRT2;

  const halfPowerEdge = (dir: 1 | -1): Edge => {
    for (let k = im + dir; k >= 0 && k < n; k += dir) {
      if (F[k]! < level) {
        const j = k - dir;
        return alpha[j]! + ((alpha[k]! - alpha[j]!) * (F[j]! - level)) / (F[j]! - F[k]!);
      }
    }
    return 'axis';
  };

  const nullEdge = (dir: 1 | -1): Edge => {
    let k = im;
    // Tolleranza 1e-12: nelle code profonde (es. binomiale) il rumore numerico crea falsi minimi.
    while (k + dir >= 0 && k + dir < n && F[k + dir]! <= F[k]! + 1e-12) k += dir;
    const atBoundary = k + dir < 0 || k + dir >= n;
    if (F[k]! < NULL_TOL * F[im]!) return alpha[k]!;
    return atBoundary ? 'axis' : null;
  };

  const width = (l: Edge, r: Edge): number | null => {
    if (l === null || r === null) return null;
    if (l === 'axis' && r === 'axis') return null;
    if (l === 'axis') return 2 * (r as number);
    if (r === 'axis') return 2 * (Math.PI - (l as number));
    return r - l;
  };

  return {
    alphaMax: alpha[im]!,
    hpbw: width(halfPowerEdge(-1), halfPowerEdge(1)),
    fnbw: width(nullEdge(-1), nullEdge(1)),
  };
}
