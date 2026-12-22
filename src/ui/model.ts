// Dallo stato della UI agli oggetti della fisica, e calcolo dei risultati con cache.
// Nessun DOM qui: solo chiamate a src/physics.
import {
  afBeamwidths,
  arrayPattern,
  broadsideDirectivityApprox,
  broadsideFirstNull,
  endfireDirectivityApprox,
  gratingLobeLimit,
  gratingLobes,
  mainBeamAlpha,
  steeringPhase,
  type AfBeamwidths,
  type LinearArray,
} from '../physics/arrayFactor';
import { ELEMENTS, isotropic, orientElement, type ElementId } from '../physics/elements';
import { linspace, sampleSphere, type Pattern, type SphereSamples } from '../physics/grid';
import { directivity, hpbw, planeCut, type PlaneCut, type PrincipalPlane } from '../physics/parameters';
import {
  planarAsLinear,
  planarGratingLobes,
  planarPattern,
  planarPhases,
  steeringUV,
  uvPattern,
  type PlanarArray,
} from '../physics/planarArray';
import { binomialWeights, chebyshevWeights, sidelobeLevelDb, taperEfficiency, uniformWeights } from '../physics/taper';
import {
  effectiveArea,
  fraunhoferDistance,
  freeSpaceLossDb,
  gain,
  HALF_WAVE_FIELD_CONSTANT,
  hertzianFieldConstant,
  hertzianRadiationResistance,
  radiationResistance,
  wavelength,
} from '../physics/antennaParams';
import {
  AXIS_VECTOR,
  dipolePolarization,
  directionalGain,
  elementFactorAlong,
  friisLinkDbm,
  maxRange,
  polarizationLossFactor,
  unitVector,
  type Vec3,
} from '../physics/link';
import { deg2rad, powerToDb } from '../physics/units';
import { fieldOnPlane, linearSources, planarSources, type Source } from '../physics/waveField';
import type { WaveData } from './plots/wave';
import type { AppState, RxKind, TaperKind } from './controls/controls';

export type Quality = 'draft' | 'full';
export const PLANES: PrincipalPlane[] = ['xz', 'yz', 'xy'];

/** Pesi del taper; undefined = uniforme (si usa la forma chiusa, più veloce). */
export function taperWeights(kind: TaperKind, n: number, sllDb: number): number[] | undefined {
  if (kind === 'binomial') return binomialWeights(n);
  if (kind === 'chebyshev') return chebyshevWeights(n, sllDb);
  return undefined;
}

export interface Model {
  key: string;
  element: Pattern;
  linear: LinearArray | null;
  planar: PlanarArray | null;
  /** Pattern totale: elemento × AF. */
  pattern: Pattern;
}

export function buildModel(s: AppState): Model {
  const element = orientElement(ELEMENTS[s.element].pattern, s.elementAxis);
  const { kind, sllDb } = s.taper;
  const taperKey = `${kind}${kind === 'chebyshev' ? sllDb : ''}`;
  const elKey = `${s.element}|${s.element === 'isotropic' ? 'z' : s.elementAxis}`;

  if (s.mode === 'linear') {
    const l = s.linear;
    const w = taperWeights(kind, l.N, sllDb);
    const linear: LinearArray = {
      N: l.N,
      dOverLambda: l.dOverLambda,
      axis: l.axis,
      phase: steeringPhase(l.dOverLambda, deg2rad(l.alphaMaxDeg)),
      ...(w ? { weights: w } : {}),
    };
    return {
      key: `${elKey}|L|${l.N}|${l.dOverLambda}|${l.axis}|${l.alphaMaxDeg}|${taperKey}`,
      element,
      linear,
      planar: null,
      pattern: arrayPattern(element, linear),
    };
  }

  if (s.mode === 'planar') {
    const p = s.planar;
    const wx = taperWeights(kind, p.M, sllDb);
    const wy = taperWeights(kind, p.N, sllDb);
    const planar: PlanarArray = {
      M: p.M,
      N: p.N,
      dx: p.dx,
      dy: p.dy,
      theta0: deg2rad(p.theta0Deg),
      phi0: deg2rad(p.phi0Deg),
      ...(wx ? { wx } : {}),
      ...(wy ? { wy } : {}),
    };
    return {
      key: `${elKey}|P|${p.M}|${p.N}|${p.dx}|${p.dy}|${p.theta0Deg}|${p.phi0Deg}|${taperKey}`,
      element,
      linear: null,
      planar,
      pattern: planarPattern(element, planar),
    };
  }

  return { key: elKey, element, linear: null, planar: null, pattern: element };
}

// ---------------------------------------------------------------------------------------------

const GRID: Record<Quality, { nTheta: number; nPhi: number; sphere: [number, number]; cut: number; hp: number; uv: number }> = {
  draft: { nTheta: 120, nPhi: 240, sphere: [61, 121], cut: 721, hp: 1441, uv: 81 },
  full: { nTheta: 360, nPhi: 720, sphere: [121, 241], cut: 1441, hp: 3601, uv: 181 },
};

export interface AntennaResult {
  D: number;
  dBi: number;
  thetaMax: number;
  phiMax: number;
  peak: number;
  omni: boolean;
  cuts: Record<PrincipalPlane, PlaneCut>;
  hpbw: Record<PrincipalPlane, number | null>;
  /** Il piano passa per la direzione di massimo? Altrimenti la sua HPBW non è quella del fascio. */
  hasPeak: Record<PrincipalPlane, boolean>;
  sphere: SphereSamples;
}

export function computeAntenna(pattern: Pattern, q: Quality): AntennaResult {
  const g = GRID[q];
  const dir = directivity(pattern, { nTheta: g.nTheta, nPhi: g.nPhi });
  const cuts = {} as Record<PrincipalPlane, PlaneCut>;
  const widths = {} as Record<PrincipalPlane, number | null>;
  const hasPeak = {} as Record<PrincipalPlane, boolean>;
  const peak = pattern(dir.thetaMax, dir.phiMax);
  for (const pl of PLANES) {
    cuts[pl] = planeCut(pattern, pl, g.cut);
    const fine = planeCut(pattern, pl, g.hp);
    widths[pl] = hpbw(fine);
    // Tolleranza 0.1 dB: il campionamento del taglio può mancare la cima di poco.
    hasPeak[pl] = Math.max(...fine.value) >= peak * 10 ** (-0.1 / 20);
  }
  return {
    D: dir.D,
    dBi: dir.dBi,
    thetaMax: dir.thetaMax,
    phiMax: dir.phiMax,
    peak,
    omni: Math.abs(dir.D - 1) < 1e-6,
    cuts,
    hpbw: widths,
    hasPeak,
    sphere: sampleSphere(pattern, g.sphere[0], g.sphere[1]),
  };
}

export interface LinearResult {
  arr: LinearArray;
  alphaMaxDeg: number;
  alphaMax: number;
  D_AF: number;
  beam: AfBeamwidths;
  gratingLobes: number;
  glLimit: number;
  sll: number | null;
  eta: number;
  uniform: boolean;
  /** D_AF con le stesse posizioni e fasi ma pesi uniformi (per misurare il costo del taper). */
  D_uniform: number;
  theory: { D?: number; DLabel?: string; fnbw?: number | null };
}

export function computeLinear(arr: LinearArray, alphaMaxDeg: number, q: Quality): LinearResult {
  const g = GRID[q];
  const alphaMax = mainBeamAlpha(arr) ?? deg2rad(alphaMaxDeg);
  const uniform = !arr.weights;
  const w = arr.weights ?? uniformWeights(arr.N);
  const dirOpts = { nTheta: g.nTheta, nPhi: g.nPhi };
  const D_AF = directivity(arrayPattern(isotropic, arr), dirOpts).D;
  const { weights: _w, ...plain } = arr;
  const theory: LinearResult['theory'] = {};
  // Le formule chiuse valgono per l'array uniforme nei due casi tipici (p.36-42).
  if (uniform && alphaMaxDeg === 90) {
    theory.D = broadsideDirectivityApprox(arr.N, arr.dOverLambda);
    theory.DLabel = '2N·d/λ';
    const b = broadsideFirstNull(arr.N, arr.dOverLambda);
    theory.fnbw = b === null ? null : 2 * b;
  } else if (uniform && (alphaMaxDeg === 0 || alphaMaxDeg === 180)) {
    theory.D = endfireDirectivityApprox(arr.N, arr.dOverLambda);
    theory.DLabel = '4N·d/λ';
  }
  return {
    arr,
    alphaMaxDeg,
    alphaMax,
    D_AF,
    D_uniform: uniform ? D_AF : directivity(arrayPattern(isotropic, plain), dirOpts).D,
    beam: afBeamwidths(arr, q === 'full' ? 20001 : 4001),
    gratingLobes: gratingLobes(arr).length,
    glLimit: gratingLobeLimit(arr.N, alphaMax),
    sll: arr.N > 1 ? sidelobeLevelDb(w, q === 'full' ? 20001 : 4001) : null,
    eta: taperEfficiency(w),
    uniform,
    theory,
  };
}

export interface PlanarResult {
  p: PlanarArray;
  D_AF: number;
  betaX: number;
  betaY: number;
  u0: number;
  v0: number;
  gratingLobes: { u: number; v: number }[];
  glLimitX: number;
  glLimitY: number;
  sllX: number | null;
  sllY: number | null;
  eta: number;
  uniform: boolean;
  D_uniform: number;
  /** Mappa u-v del pattern totale nell'emisfero z ≥ 0 (null fuori dal cerchio visibile). */
  uv: { u: number[]; v: number[]; z: (number | null)[][] };
}

export function computePlanar(p: PlanarArray, total: Pattern, q: Quality): PlanarResult {
  const g = GRID[q];
  const { betaX, betaY } = planarPhases(p);
  const { u0, v0 } = steeringUV(p);
  const { x, y } = planarAsLinear(p);
  const wx = x.weights ?? uniformWeights(p.M);
  const wy = y.weights ?? uniformWeights(p.N);
  const axis = linspace(-1, 1, g.uv);
  const f = uvPattern(total);
  const dirOpts = { nTheta: g.nTheta, nPhi: g.nPhi };
  const D_AF = directivity(planarPattern(isotropic, p), dirOpts).D;
  const { wx: _x, wy: _y, ...plain } = p;
  const uniform = !p.wx && !p.wy;
  return {
    p,
    D_AF,
    D_uniform: uniform ? D_AF : directivity(planarPattern(isotropic, plain), dirOpts).D,
    betaX,
    betaY,
    u0,
    v0,
    gratingLobes: planarGratingLobes(p),
    // Limite applicato a ciascuna direzione, con cos α_max = u₀ e v₀.
    glLimitX: gratingLobeLimit(p.M, Math.acos(Math.min(1, Math.abs(u0)))),
    glLimitY: gratingLobeLimit(p.N, Math.acos(Math.min(1, Math.abs(v0)))),
    sllX: p.M > 1 ? sidelobeLevelDb(wx, 4001) : null,
    sllY: p.N > 1 ? sidelobeLevelDb(wy, 4001) : null,
    eta: taperEfficiency(wx) * taperEfficiency(wy),
    uniform,
    uv: { u: axis, v: axis, z: axis.map((v) => axis.map((u) => f(u, v))) },
  };
}

/** Cache per chiave e qualità; una richiesta draft usa volentieri un risultato full già pronto. */
export class ResultCache<T> {
  private map = new Map<string, T>();
  get(key: string, q: Quality, make: () => T): T {
    const full = this.map.get(`${key}#full`);
    if (full !== undefined) return full;
    const k = `${key}#${q}`;
    let v = this.map.get(k);
    if (v === undefined) {
      v = make();
      if (this.map.size > 48) this.map.clear();
      this.map.set(k, v);
    }
    return v;
  }
}

// ---------------------------------------------------------------------------------------------
// Guadagno, area equivalente, R_rad e collegamento: conti istantanei, senza cache.

export interface LinkResult {
  lambda: number;
  /** Guadagno massimo del trasmettitore. */
  G: number;
  GDbi: number;
  /** Direzione del ricevitore vista dal trasmettitore, e |F|/|F|_max in quella direzione. */
  dir: { theta: number; phi: number; r: Vec3 };
  Fratio: number;
  /** G_t nella direzione del ricevitore. */
  Gt: number;
  GtDbi: number;
  /** Il dipolo trasmittente è puntato verso il ricevitore lungo il suo asse (non irradia). */
  txOnAxis: boolean;
  /** Ricevitore: G_r verso il trasmettitore; per un elemento anche D_el, |f| e l'asse. */
  rx: { kind: RxKind; G: number; GDbi: number; D: number | null; f: number | null; axis: Vec3 | null; cosAxis: number | null };
  /** PLF = (ê_t·ê_r)²; defined = false se una delle due polarizzazioni non è definita (isotropico, G_r fisso). */
  plf: number;
  plfDefined: boolean;
  plfCos: number | null;
  /** A_eq in m² e in unità di λ². */
  Aeq: number;
  AeqLambda2: number;
  /** R_rad [Ω] solo per un dipolo isolato; null con l'isotropico o con un array. */
  Rrad: number | null;
  RradNote: string;
  PrDbm: number;
  fsplDb: number;
  /** Sensibilità, portata massima (Friis invertita) e margine P_r − P_min alla distanza scelta. */
  PminDbm: number;
  Rmax: number;
  marginDb: number;
  /** Sotto questa distanza Friis non vale: max(2D²/λ, 10λ). */
  nearLimit: number;
  /** Dimensione massima dell'antenna [m] e distanza di Fraunhofer 2D²/λ [m]. */
  size: number;
  farField: number;
}

/** Dimensione massima indicativa: lunghezza del dipolo, o estensione dell'array (N·d, diagonale per il planare). */
function antennaSizeLambda(s: AppState): number {
  const el = s.element === 'halfWave' ? 0.5 : s.element === 'hertzian' ? s.hertzLOverLambda : 0;
  if (s.mode === 'linear') return Math.max(el, s.linear.N * s.linear.dOverLambda);
  if (s.mode === 'planar') return Math.max(el, Math.hypot(s.planar.M * s.planar.dx, s.planar.N * s.planar.dy));
  return el;
}

const elementD = new Map<ElementId, number>();
/** Direttività di un elemento isolato (non dipende dall'orientamento), calcolata una volta. */
function elementDirectivity(id: ElementId): number {
  let D = elementD.get(id);
  if (D === undefined) {
    D = directivity(ELEMENTS[id].pattern, { nTheta: GRID.full.nTheta, nPhi: GRID.full.nPhi }).D;
    elementD.set(id, D);
  }
  return D;
}

export function computeLink(ant: AntennaResult, pattern: Pattern, s: AppState): LinkResult {
  const L = s.link;
  const lambda = wavelength(L.fMHz * 1e6);
  const G = gain(L.etaRad, ant.D);
  const GDbi = powerToDb(G);

  // Trasmettitore: guadagno e polarizzazione nella direzione del ricevitore.
  const theta = L.aim === 'max' ? ant.thetaMax : deg2rad(L.thetaRDeg);
  const phi = L.aim === 'max' ? ant.phiMax : deg2rad(L.phiRDeg);
  const r = unitVector(theta, phi);
  const Fratio = pattern(theta, phi) / ant.peak;
  const Gt = directionalGain(G, Fratio, 1);
  const txPol = s.element === 'isotropic' ? undefined : dipolePolarization(AXIS_VECTOR[s.elementAxis], r);

  // Ricevitore: guadagno verso il trasmettitore (direzione −r̂) e polarizzazione.
  let rx: LinkResult['rx'];
  let rxPol: Vec3 | null | undefined;
  if (L.rx === 'custom') rx = { kind: 'custom', G: 10 ** (L.GrDbi / 10), GDbi: L.GrDbi, D: null, f: null, axis: null, cosAxis: null };
  else {
    const axis = unitVector(deg2rad(L.rxThetaDeg), deg2rad(L.rxPhiDeg));
    const D = elementDirectivity(L.rx);
    const f = elementFactorAlong(ELEMENTS[L.rx].pattern, axis, r);
    const Gr = directionalGain(D, f, 1);
    rx = { kind: L.rx, G: Gr, GDbi: powerToDb(Gr), D, f, axis: L.rx === 'isotropic' ? null : axis, cosAxis: axis[0] * r[0] + axis[1] * r[1] + axis[2] * r[2] };
    if (L.rx !== 'isotropic') rxPol = dipolePolarization(axis, r);
  }
  const plfDefined = !!txPol && !!rxPol;
  const plfCos = plfDefined ? txPol![0] * rxPol![0] + txPol![1] * rxPol![1] + txPol![2] * rxPol![2] : null;
  const plf = plfDefined ? polarizationLossFactor(txPol!, rxPol!) : 1;
  const PrDbm = friisLinkDbm(L.PtDbm, powerToDb(Gt), rx.GDbi, plf, lambda, L.distance);

  let Rrad: number | null = null;
  let RradNote = '';
  if (s.mode !== 'none') RradNote = 'requires mutual coupling, not modeled';
  else if (s.element === 'isotropic') RradNote = 'the isotropic radiator is not a physical antenna';
  else if (s.element === 'halfWave') {
    Rrad = radiationResistance(HALF_WAVE_FIELD_CONSTANT, ant.D);
    RradNote = 'η₀/(πD) · theory: ≈ 73 Ω';
  } else {
    Rrad = radiationResistance(hertzianFieldConstant(s.hertzLOverLambda), ant.D);
    RradNote = `80π²(L/λ)² = ${hertzianRadiationResistance(s.hertzLOverLambda).toFixed(3)} Ω`;
  }
  const size = antennaSizeLambda(s) * lambda;
  return {
    lambda,
    G,
    GDbi,
    Aeq: effectiveArea(G, lambda),
    AeqLambda2: effectiveArea(G, 1),
    Rrad,
    RradNote,
    dir: { theta, phi, r },
    Fratio,
    Gt,
    GtDbi: powerToDb(Gt),
    txOnAxis: txPol === null,
    rx,
    plf,
    plfDefined,
    plfCos,
    PrDbm,
    PminDbm: L.PminDbm,
    Rmax: maxRange(L.PtDbm, powerToDb(Gt), rx.GDbi, plf, lambda, L.PminDbm),
    marginDb: PrDbm - L.PminDbm,
    fsplDb: freeSpaceLossDb(lambda, s.link.distance),
    size,
    farField: fraunhoferDistance(size, lambda),
    nearLimit: Math.max(fraunhoferDistance(size, lambda), 10 * lambda),
  };
}

/** P_r(R) su una griglia logaritmica che comprende R, R_max e il limite del campo lontano. */
export function linkSweep(l: LinkResult, R: number, n = 241): { R: number[]; Pr: number[] } {
  const pts = [R, l.nearLimit, ...(l.Rmax > 0 ? [l.Rmax] : [])];
  const lo = Math.log10(Math.min(...pts) / 10);
  const hi = Math.log10(Math.max(...pts) * 10);
  const Rs = linspace(lo, hi, n).map((e) => 10 ** e);
  // In dB P_r scende di 20 dB per decade: P_r(R) = P_r(R₀) − 20 log₁₀(R/R₀).
  return { R: Rs, Pr: Rs.map((x) => l.PrDbm - 20 * Math.log10(x / R)) };
}

// ---------------------------------------------------------------------------------------------
// Onda: fasori su un piano verticale che contiene l'array (o il dipolo) e la direzione del fascio.


export function computeWave(m: Model, s: AppState): WaveData {
  let sources: Source[];
  let u: [number, number, number] = [1, 0, 0];
  let uLabel = 'x';
  let extent = 0;
  if (m.linear) {
    sources = linearSources(m.linear);
    extent = (m.linear.N - 1) * m.linear.dOverLambda;
    if (m.linear.axis === 'y') {
      u = [0, 1, 0];
      uLabel = 'y';
    }
  } else if (m.planar) {
    sources = planarSources(m.planar);
    extent = Math.hypot((m.planar.M - 1) * m.planar.dx, (m.planar.N - 1) * m.planar.dy);
    // Piano verticale all'azimut di puntamento: contiene il fascio.
    const ph = m.planar.phi0;
    u = [Math.cos(ph), Math.sin(ph), 0];
    uLabel = s.planar.phi0Deg === 0 ? 'x' : `ρ (φ = ${s.planar.phi0Deg}°)`;
  } else {
    sources = [{ x: 0, y: 0, z: 0, amp: 1, phase: 0 }];
    if (s.element !== 'isotropic' && s.elementAxis === 'y') {
      u = [0, 1, 0];
      uLabel = 'y';
    }
  }
  const half = Math.min(12, Math.max(4, extent * 0.75 + 2.5));
  // Il costo è (sorgenti × punti): con molti elementi la griglia si dirada (al massimo ~2·10⁶ termini).
  const n = Math.max(61, Math.min(121, Math.floor(Math.sqrt(2e6 / sources.length))));
  const f = fieldOnPlane(sources, m.element, { u, v: [0, 0, 1] }, half, n);
  // Proiezione degli elementi sul piano (u, z).
  const markers = { u: sources.map((q) => q.x * u[0] + q.y * u[1] + q.z * u[2]), v: sources.map((q) => q.z) };
  return { coord: f.coord, re: f.re, im: f.im, uLabel, vLabel: 'z', markers };
}
