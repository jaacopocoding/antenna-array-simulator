// Parametri d'antenna estratti numericamente da un pattern |E(θ, φ)|.
import { integrationGrid, linspace, type Axis, type Pattern } from './grid';
import { powerToDb } from './units';

export interface DirectivityResult {
  /** Direttività massima (lineare). */
  D: number;
  /** Direttività massima in dBi. */
  dBi: number;
  /** Direzione di massimo irraggiamento. */
  thetaMax: number;
  phiMax: number;
}

export interface DirectivityOptions {
  nTheta?: number;
  nPhi?: number;
}

/**
 * Direttività come rapporto tra intensità massima e intensità media:
 *   d(θ,φ) = |F|² / ⟨|F|²⟩,  ⟨|F|²⟩ = (1/4π) ∫∫ |F|² sinθ dθ dφ,  D = max d
 * Fonte: slide Arrays p.38 (stessa definizione per un pattern qualsiasi).
 * L'integrale usa la griglia di integrationGrid (sinθ integrato esattamente per cella); il massimo è cercato su una griglia
 * chiusa che contiene θ = 90° quando nTheta è pari.
 */
export function directivity(pattern: Pattern, opts: DirectivityOptions = {}): DirectivityResult {
  const nTheta = opts.nTheta ?? 360;
  const nPhi = opts.nPhi ?? 720;

  const g = integrationGrid(nTheta, nPhi);
  let integral = 0;
  for (let i = 0; i < g.theta.length; i++) {
    const t = g.theta[i]!;
    const w = g.weight[i]! * g.dPhi;
    for (const p of g.phi) {
      const f = pattern(t, p);
      integral += f * f * w;
    }
  }

  let max = -Infinity;
  let thetaMax = 0;
  let phiMax = 0;
  const thetaSearch = linspace(0, Math.PI, nTheta + 1);
  for (const t of thetaSearch) {
    for (const p of g.phi) {
      const f = pattern(t, p);
      if (f > max + 1e-12) {
        max = f;
        thetaMax = t;
        phiMax = p;
      }
    }
  }

  // Raffinamento locale: con fasci stretti (array grandi) il picco vero può cadere tra due
  // nodi e il massimo campionato sottostimerebbe D. Griglia 11×11 attorno al migliore,
  // passo ridotto di 5 volte a ogni giro.
  // Offset in ordine 0, −1, +1, −2, +2, …: a parità di valore vince lo spostamento più piccolo,
  // così un pattern che non dipende da φ non si vede cambiare φ per nulla.
  const offsets = [0, -1, 1, -2, 2, -3, 3, -4, 4, -5, 5];
  let stepT = Math.PI / nTheta;
  let stepP = g.dPhi;
  for (let iter = 0; iter < 6; iter++) {
    const t0 = thetaMax;
    const p0 = phiMax;
    for (const a of offsets) {
      const t = Math.min(Math.PI, Math.max(0, t0 + (a * stepT) / 5));
      for (const b of offsets) {
        const p = p0 + (b * stepP) / 5;
        const f = pattern(t, p);
        if (f > max + 1e-15) {
          max = f;
          thetaMax = t;
          phiMax = ((p % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
        }
      }
    }
    stepT /= 5;
    stepP /= 5;
  }

  const D = (4 * Math.PI * max * max) / integral;
  return { D, dBi: powerToDb(D), thetaMax, phiMax };
}

/**
 * Piani principali (cerchi completi):
 *  - xz: χ = θ da +z verso +x (metà φ = 0), poi torna da −x (metà φ = 180°)
 *  - yz: χ = θ da +z verso +y (metà φ = 90°), poi torna da −y (metà φ = 270°)
 *  - xy: θ = 90°, χ = φ da +x
 */
export type PrincipalPlane = 'xz' | 'yz' | 'xy';

export interface PlaneCut {
  plane: PrincipalPlane;
  /** Angolo χ ∈ [0, 2π] lungo il cerchio del piano (vedi PrincipalPlane). */
  angle: number[];
  value: number[];
}

/** Taglio del pattern in un piano principale, giro completo (estremi inclusi). */
export function planeCut(pattern: Pattern, plane: PrincipalPlane, n = 721): PlaneCut {
  const angle = linspace(0, 2 * Math.PI, n);
  const phiFront = plane === 'yz' ? Math.PI / 2 : 0;
  const value = angle.map((chi) => {
    if (plane === 'xy') return pattern(Math.PI / 2, chi);
    return chi <= Math.PI ? pattern(chi, phiFront) : pattern(2 * Math.PI - chi, phiFront + Math.PI);
  });
  return { plane, angle, value };
}

/**
 * Piani E e H di un dipolo orientato lungo un asse: il piano E contiene l'asse del dipolo
 * (e quindi il campo E), il piano H è perpendicolare all'asse. Entrambi passano per una
 * direzione di massimo; per il dipolo lungo z il massimo è nel piano xy, per x e y è su z.
 */
export function ehPlanes(axis: Axis): { E: PrincipalPlane; H: PrincipalPlane } {
  switch (axis) {
    case 'z':
      return { E: 'xz', H: 'xy' };
    case 'x':
      return { E: 'xz', H: 'yz' };
    case 'y':
      return { E: 'yz', H: 'xz' };
  }
}

/**
 * Larghezza del fascio a metà potenza (−3 dB, cioè |E| = max/√2) del lobo principale
 * in un taglio. Restituisce null se il taglio non scende mai sotto −3 dB (piano omnidirezionale).
 * Interpolazione lineare tra i campioni che attraversano la soglia.
 */
export function hpbw(cut: PlaneCut): number | null {
  // L'ultimo campione coincide col primo (giro chiuso): lo escludiamo.
  const m = cut.value.length - 1;
  if (m < 3) return null;
  const v = cut.value.slice(0, m);
  const step = (cut.angle[m]! - cut.angle[0]!) / m;

  let im = 0;
  for (let i = 1; i < m; i++) if (v[i]! > v[im]! + 1e-12) im = i;
  const level = v[im]! / Math.SQRT2;
  if (!v.some((x) => x < level)) return null;

  const halfWidth = (dir: 1 | -1): number => {
    let prev = v[im]!;
    for (let k = 1; k < m; k++) {
      const cur = v[(((im + dir * k) % m) + m) % m]!;
      if (cur < level) return k - 1 + (prev - level) / (prev - cur);
      prev = cur;
    }
    return NaN;
  };

  const width = (halfWidth(1) + halfWidth(-1)) * step;
  return Number.isFinite(width) ? width : null;
}
