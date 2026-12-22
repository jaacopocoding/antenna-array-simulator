// Quali metriche mostrare, con i valori attesi dalla teoria accanto a quelli calcolati.
import type { ElementId } from '../physics/elements';
import type { Axis } from '../physics/grid';
import { ehPlanes, type PrincipalPlane } from '../physics/parameters';
import { psiHalfPower } from '../physics/arrayFactor';
import { ETA0, hertzianFieldConstant } from '../physics/antennaParams';
import { chebyshevX0, taperEfficiency, uniformWeights } from '../physics/taper';
import { rad2deg } from '../physics/units';
import type { CardGroup, Card, Formula, Tone } from './metrics';
import type { AppState } from './controls/controls';
import type { AntennaResult, LinearResult, LinkResult, PlanarResult } from './model';

/** Valori di riferimento per l'elemento singolo. */
const REFERENCE: Record<ElementId, { D: string; hpbwE: string }> = {
  isotropic: { D: 'theory: 1 (0 dBi)', hpbwE: '' },
  hertzian: { D: 'theory: 1.5 (1.76 dBi)', hpbwE: 'theory: 90°' },
  halfWave: { D: 'theory: ≈ 1.64 (2.15 dBi)', hpbwE: 'theory: ≈ 78°' },
};

export const fmtDeg = (a: number | null, digits = 1) => (a === null ? '—' : `${rad2deg(a).toFixed(digits)}°`);

/** Formatta senza mostrare "−0" per valori che si arrotondano a zero. */
export const fixed = (x: number, digits: number) => {
  const s = x.toFixed(digits);
  return Number(s) === 0 ? (0).toFixed(digits) : s;
};

/** Direzione (θ, φ) in gradi interi: φ riportato in [0°, 360°), omesso sui poli. */
export function direction(theta: number, phi: number): string {
  const t = Math.round(rad2deg(theta));
  if (t === 0 || t === 180) return `θ = ${t}°`;
  const p = ((Math.round(rad2deg(phi)) % 360) + 360) % 360;
  return `θ = ${t}°, φ = ${p}°`;
}

const fmtSll = (x: number | null) => (x === null ? 'none' : `${fixed(x, 1).replace('-', '−')} dB`);

// ---------------------------------------------------------------------------------------------
// Formule mostrate accanto ai valori: la formula generale, i numeri sostituiti, la sorgente.

/** Numero col meno tipografico, per le formule. */
const num = (x: number, digits: number) => fixed(x, digits).replace('-', '−');
const deg = (a: number, digits = 1) => `${num(rad2deg(a), digits)}°`;
const sum = (w: readonly number[]) => w.reduce((a, b) => a + b, 0);

type Taper = AppState['taper'];

const SRC_D = 'Lecture slides (Arrays), p. 38';
const D_EXPR = 'D = |F|²_max / ⟨|F|²⟩,  ⟨|F|²⟩ = (1/4π) ∬ |F|² sinθ dθ dφ';
const HPBW_EXPR = '|F| = |F|_max/√2 (−3 dB) on both sides of the maximum, in the plane';

/** Livello dei lobi laterali secondo il tipo di taper (N elementi lungo quell'asse). */
function sllFormula(N: number, taper: Taper): Formula {
  if (taper.kind === 'binomial')
    return { expr: 'AF = |cos(ψ/2)|^(N−1)', sub: 'monotonically decreasing for |ψ| ≤ π: no sidelobes', source: 'Balanis §6.8.2' };
  if (taper.kind === 'chebyshev' && N > 2) {
    const R = 10 ** (taper.sllDb / 20);
    return {
      expr: 'AF = T_{N−1}(x₀ cos(ψ/2)),  x₀ = cosh(acosh R / (N−1)),  R = 10^(SLL/20)',
      sub: `R = 10^(${taper.sllDb}/20) = ${R.toFixed(2)},  x₀ = cosh(acosh ${R.toFixed(2)} / ${N - 1}) = ${chebyshevX0(N, taper.sllDb).toFixed(3)}`,
      source: 'Balanis §6.8.3',
    };
  }
  return {
    expr: 'maximum of F_N(ψ) outside the main lobe, over one period of ψ',
    sub: 'large N: first sidelobe at ψ ≈ 3π/N, 20 log₁₀(2/(3π)) = −13.26 dB',
    source: 'Lecture slides (Arrays), p. 28',
  };
}

function etaFormula(w: readonly number[]): Formula {
  const N = w.length;
  const s1 = sum(w);
  const s2 = sum(w.map((x) => x * x));
  return {
    expr: 'η = (Σwₙ)² / (N Σwₙ²)',
    sub: `(${s1.toFixed(3)})² / (${N}·${s2.toFixed(3)}) = ${taperEfficiency(w).toFixed(3)}`,
    source: 'Classical formulation (Balanis ch. 6), exact for a linear array with d = λ/2',
  };
}

/**
 * Etichetta E/H del piano per un dipolo orientato lungo axis (nessuna per l'isotropico):
 * ogni piano che contiene l'asse del dipolo è un piano E, quello perpendicolare è il piano H.
 */
export function planeTag(plane: PrincipalPlane, element: ElementId, axis: Axis): string {
  if (element === 'isotropic') return '';
  return plane.includes(axis) ? 'E' : 'H';
}

export function antennaCards(r: AntennaResult, element: ElementId, axis: Axis, single: boolean): Card[] {
  const ref = single ? REFERENCE[element] : null;
  const eh = ehPlanes(axis);
  const hp = (pl: PrincipalPlane): Card => {
    const tag = planeTag(pl, element, axis);
    const w = r.hpbw[pl];
    const label = `HPBW, ${pl} plane${tag ? ` (${tag})` : ''}`;
    const formula: Formula = { expr: HPBW_EXPR, source: 'Definition of HPBW' };
    if (!r.hasPeak[pl]) return { label, value: '—', note: 'maximum not in this plane', formula: { ...formula, sub: 'the cut does not contain the maximum, so its width is not the beamwidth' } };
    if (single && w !== null && pl === eh.E && element === 'hertzian') formula.sub = 'sin θ = 1/√2 → θ = 45°, 135° → 90°';
    else if (single && w !== null && pl === eh.E && element === 'halfWave') formula.sub = 'cos(π/2·cos θ)/sin θ = 1/√2: numerical solution';
    else if (w === null) formula.sub = '|F| never drops by 3 dB in this plane';
    return {
      label,
      value: fmtDeg(w),
      note: pl === eh.E && ref?.hpbwE ? ref.hpbwE : w === null ? 'no −3 dB point' : '',
      formula,
    };
  };
  const dSub = !single
    ? 'F = F_el · AF: numerical integral over the sphere'
    : element === 'isotropic'
      ? '|F| = 1: ⟨1⟩ = 1 → D = 1'
      : element === 'hertzian'
        ? '|F| = sin θ: ⟨sin²θ⟩ = 2/3 → D = 3/2'
        : 'no elementary closed form: numerical integral over the sphere';
  return [
    { label: 'Directivity D', value: r.D.toFixed(r.D < 100 ? 3 : 1), note: ref?.D ?? '', formula: { expr: D_EXPR, sub: dSub, source: SRC_D } },
    {
      label: 'D in dBi',
      value: r.dBi.toFixed(2),
      formula: { expr: 'D_dBi = 10 log₁₀ D', sub: `10 log₁₀ ${r.D.toFixed(3)} = ${r.dBi.toFixed(2)} dBi`, source: 'Definition (dB relative to an isotropic radiator)' },
    },
    {
      label: 'Direction of maximum',
      value: r.omni ? 'all directions' : direction(r.thetaMax, r.phiMax),
      text: true,
      formula: {
        expr: '(θ, φ) where |F| is maximum',
        sub: single ? '' : 'array factor maximum: element contributions in phase (ψ = 0)',
        source: 'Numerical search with local refinement',
      },
    },
    hp('xz'),
    hp('yz'),
    hp('xy'),
  ];
}

/** η = (Σw)²/(NΣw²) è la stima classica (esatta per il lineare a d = λ/2); la nota riporta il calo vero di D. */
function taperCard(eta: number, D: number, Duni: number, uniform: boolean, formula: Formula): Card {
  return {
    label: 'Taper efficiency η',
    value: eta.toFixed(3),
    note: uniform ? '' : `D: ${num(10 * Math.log10(D / Duni), 2)} dB with respect to uniform`,
    formula,
  };
}

export function linearCards(l: LinearResult, taper: Taper): CardGroup {
  const a = l.arr;
  const N = a.N;
  const d = a.dOverLambda.toFixed(2);
  const w = a.weights ?? uniformWeights(N);
  const tapered = !l.uniform;
  const dFormula: Formula = { expr: 'D = |AF|²_max / ⟨|AF|²⟩', source: SRC_D };
  if (l.theory.D !== undefined) {
    const factor = Math.round(l.theory.D / (N * a.dOverLambda));
    dFormula.sub = `≈ ${l.theory.DLabel} = ${factor}·${N}·${d} = ${l.theory.D.toFixed(2)}`;
    dFormula.source = `${SRC_D}; approximation: p. ${factor === 2 ? '39' : '42'}`;
  } else dFormula.sub = 'numerical integral (the approximations 2N·d/λ and 4N·d/λ hold for uniform broadside and end-fire arrays)';
  const hpFormula: Formula = {
    expr: 'F(ψ_HP) = 1/√2,  ψ = kd cos α + φ → cos α = (±ψ_HP − φ)/(kd)',
    sub: tapered ? 'weighted AF: ψ_HP found numerically' : `F_N: ψ_HP = ${psiHalfPower(N).toFixed(3)} rad ≈ 0.45·(2π/N)`,
    source: 'Lecture slides (Arrays), pp. 24–28, 47',
  };
  let fnFormula: Formula;
  if (taper.kind === 'binomial') fnFormula = { expr: 'AF = |cos(ψ/2)|^(N−1): only null at ψ = ±π', source: 'Balanis §6.8.2' };
  else if (tapered) fnFormula = { expr: 'first zero of T_{N−1}(x₀ cos(ψ/2)), then ψ → α', sub: 'found numerically', source: 'Balanis §6.8.3' };
  else {
    fnFormula = { expr: 'first nulls ψ = ±2π/N → cos α = (±2π/N − φ)/(kd)', source: 'Lecture slides (Arrays), p. 28' };
    if (l.theory.fnbw !== undefined) {
      const ratio = 1 / (N * a.dOverLambda);
      fnFormula.sub =
        l.theory.fnbw === null
          ? `broadside: λ/(N d) = 1/(${N}·${d}) = ${ratio.toFixed(3)} > 1, no null`
          : `broadside: β_FN = asin(1/(${N}·${d})) = ${deg(l.theory.fnbw / 2, 2)} → 2β_FN = ${deg(l.theory.fnbw, 2)}`;
      fnFormula.source = 'Lecture slides (Arrays), pp. 28, 36';
    }
  }
  const glTone: Tone = l.gratingLobes > 0 ? 'bad' : a.dOverLambda > l.glLimit + 1e-9 ? 'warn' : 'ok';
  const dNote =
    l.theory.D === undefined
      ? l.uniform
        ? ''
        : ''
      : l.gratingLobes > 0
        ? `${l.theory.DLabel} not valid with grating lobes`
        : `approx.: ${l.theory.DLabel} = ${l.theory.D.toFixed(2)}`;
  const fnNote =
    l.theory.fnbw === undefined ? '' : l.theory.fnbw === null ? 'no null in the visible range' : `closed form: 2β_FN = ${fmtDeg(l.theory.fnbw)}`;
  return {
    id: 'array',
    tab: 'Linear array',
    title: `Linear array factor · N = ${a.N}, d/λ = ${a.dOverLambda.toFixed(2)}, ${a.axis} axis`,
    cards: [
      { label: 'Array factor directivity', value: l.D_AF.toFixed(2), note: dNote, formula: dFormula },
      {
        label: 'Progressive phase φ',
        value: `${num(rad2deg(a.phase), 1)}°`,
        note: `α_max = ${fmtDeg(l.alphaMax, 0)}`,
        formula: {
          expr: 'φ = −kd cos α_max',
          sub: `φ = −360°·${d}·cos ${l.alphaMaxDeg}° = ${deg(a.phase)}`,
          source: 'Lecture slides (Arrays), pp. 31–32 (broadside: φ = 0, end-fire: φ = −kd)',
        },
      },
      { label: 'HPBW in α', value: fmtDeg(l.beam.hpbw), formula: hpFormula },
      { label: 'FNBW in α', value: fmtDeg(l.beam.fnbw), note: fnNote, formula: fnFormula },
      { label: 'Sidelobe level (SLL)', value: fmtSll(l.sll), note: l.uniform ? 'uniform, large N: −13.26 dB' : '', text: true, formula: sllFormula(N, taper) },
      taperCard(l.eta, l.D_AF, l.D_uniform, l.uniform, etaFormula(w)),
      {
        label: 'Grating lobes',
        value: l.gratingLobes > 0 ? `${l.gratingLobes} visible` : 'none',
        note: (l.gratingLobes === 0 && glTone === 'warn' ? 'above the (conservative) limit · ' : '') + `limit: d/λ ≤ ${l.glLimit.toFixed(3)}`,
        tone: glTone,
        text: true,
        formula: {
          expr: 'd/λ ≤ (1 − 1/N) / (1 + |cos α_max|)',
          sub: `(1 − 1/${N}) / (1 + |cos ${fmtDeg(l.alphaMax, 0)}|) = ${l.glLimit.toFixed(3)}`,
          source: 'Lecture slides (Arrays), pp. 35, 45–47',
        },
      },
    ],
  };
}

export function planarCards(r: PlanarResult, taper: Taper): CardGroup {
  const p = r.p;
  const t0 = Math.round(rad2deg(p.theta0));
  const f0 = Math.round(rad2deg(p.phi0));
  const wx = p.wx ?? uniformWeights(p.M);
  const wy = p.wy ?? uniformWeights(p.N);
  const etaX = taperEfficiency(wx);
  const etaY = taperEfficiency(wy);
  const Lx = p.M * p.dx;
  const Ly = p.N * p.dy;
  const dEst = r.eta * 2 * Math.PI * Lx * Ly * Math.cos(p.theta0);
  const gl = r.gratingLobes.length;
  const over = p.dx > r.glLimitX + 1e-9 || p.dy > r.glLimitY + 1e-9;
  const glTone: Tone = gl > 0 ? 'bad' : over ? 'warn' : 'ok';
  return {
    id: 'array',
    tab: 'Planar array',
    title: `Planar array factor · ${p.M}×${p.N}, d_x = ${p.dx.toFixed(2)}λ, d_y = ${p.dy.toFixed(2)}λ`,
    cards: [
      {
        label: 'Array factor directivity',
        value: r.D_AF.toFixed(r.D_AF < 100 ? 2 : 1),
        note: 'radiates towards both z > 0 and z < 0',
        formula: {
          expr: 'D = |AF|²_max / ⟨|AF|²⟩;  approx.: D ≈ η·2πA/λ²·cos θ₀ (A = M d_x · N d_y)',
          sub: `≈ ${r.eta.toFixed(3)}·2π·${Lx.toFixed(2)}·${Ly.toFixed(2)}·cos ${t0}° = ${dEst.toFixed(1)} (large array, d ≤ λ/2)`,
          source: `${SRC_D}; approximation: aperture radiating on both sides (Balanis §6.10)`,
        },
      },
      {
        label: 'Steering direction',
        value: direction(p.theta0, p.phi0),
        note: `u₀ = ${num(r.u0, 3)}, v₀ = ${num(r.v0, 3)}`,
        text: true,
        formula: {
          expr: 'u₀ = sin θ₀ cos φ₀,  v₀ = sin θ₀ sin φ₀',
          sub: `u₀ = sin ${t0}°·cos ${f0}° = ${num(r.u0, 3)},  v₀ = sin ${t0}°·sin ${f0}° = ${num(r.v0, 3)}`,
          source: 'Balanis §6.10',
        },
      },
      {
        label: 'Phases β_x, β_y',
        value: `${num(rad2deg(r.betaX), 1)}°, ${num(rad2deg(r.betaY), 1)}°`,
        text: true,
        formula: {
          expr: 'β_x = −kd_x u₀,  β_y = −kd_y v₀',
          sub: `β_x = −360°·${p.dx.toFixed(2)}·${num(r.u0, 3)} = ${deg(r.betaX)},  β_y = −360°·${p.dy.toFixed(2)}·${num(r.v0, 3)} = ${deg(r.betaY)}`,
          source: 'Balanis §6.10 (same rule as φ = −kd cos α_max for the linear array)',
        },
      },
      {
        label: 'SLL along x, y',
        value: `${fmtSll(r.sllX)}`,
        note: `y: ${fmtSll(r.sllY)}`,
        text: true,
        formula: {
          ...sllFormula(p.M, taper),
          expr: `AF = AF_x(ψ_x)·AF_y(ψ_y): each axis behaves as a linear array.  ${sllFormula(p.M, taper).expr}`,
        },
      },
      taperCard(r.eta, r.D_AF, r.D_uniform, r.uniform, {
        expr: 'η = η_x·η_y,  η_x = (Σwₘ)² / (M Σwₘ²)',
        sub: `${etaX.toFixed(3)}·${etaY.toFixed(3)} = ${r.eta.toFixed(3)}`,
        source: 'Classical formulation (Balanis ch. 6), separable taper',
      }),
      {
        label: 'Grating lobes',
        value: gl > 0 ? `${gl} visible` : 'none',
        note: `limits: d_x/λ ≤ ${r.glLimitX.toFixed(2)}, d_y/λ ≤ ${r.glLimitY.toFixed(2)}`,
        tone: glTone,
        text: true,
        formula: {
          expr: 'lobes at (u₀ + p/d_x, v₀ + q/d_y) with u² + v² ≤ 1;  per axis: d ≤ (1 − 1/M)/(1 + |u₀|)',
          sub: `d_x ≤ (1 − 1/${p.M})/(1 + ${Math.abs(r.u0).toFixed(3)}) = ${r.glLimitX.toFixed(3)},  d_y ≤ (1 − 1/${p.N})/(1 + ${Math.abs(r.v0).toFixed(3)}) = ${r.glLimitY.toFixed(3)}`,
          source: 'Balanis §6.10; linear-array limit (lecture slides, pp. 45–47) applied to each axis',
        },
      },
    ],
  };
}

/** Tre cifre significative, senza mai passare alla notazione esponenziale (1080, non 1.08e+3). */
const sig3 = (x: number): string => {
  const t = x.toPrecision(3);
  return t.includes('e') ? String(Number(t)) : t;
};

/** Lunghezza con l'unità più leggibile. */
export function fmtLength(m: number): string {
  if (m >= 1000) return `${sig3(m / 1000)} km`;
  if (m >= 1) return `${sig3(m)} m`;
  if (m >= 0.01) return `${sig3(m * 100)} cm`;
  return `${sig3(m * 1000)} mm`;
}

export function fmtArea(m2: number): string {
  if (m2 >= 1) return `${sig3(m2)} m²`;
  if (m2 >= 1e-4) return `${sig3(m2 * 1e4)} cm²`;
  return `${sig3(m2 * 1e6)} mm²`;
}

export function linkCards(l: LinkResult, s: AppState): CardGroup {
  const R = s.link.distance;
  const tooClose = R < l.farField || R < 10 * l.lambda;
  const eta = s.link.etaRad;
  const D = l.G / eta;
  let rradSub = `not computed: ${l.RradNote}`;
  if (l.Rrad !== null && s.element === 'halfWave')
    rradSub = `C = 1/(2π): R_rad = η₀/(πD) = ${ETA0.toFixed(2)}/(π·${D.toFixed(3)}) = ${l.Rrad.toPrecision(3)} Ω`;
  else if (l.Rrad !== null) {
    const C = hertzianFieldConstant(s.hertzLOverLambda);
    rradSub = `C = (L/λ)/2 = ${C.toPrecision(3)}: R_rad = 4π·${ETA0.toFixed(2)}·${C.toPrecision(3)}²/${D.toFixed(3)} = ${l.Rrad.toPrecision(3)} Ω`;
  }
  const dB = (x: number, digits = 2) => (Number.isFinite(x) ? `${num(x, digits)} dB` : '−∞ dB');
  const dBi = (x: number) => (Number.isFinite(x) ? `${num(x, 2)} dBi` : '−∞ dBi');

  // Trasmettitore verso il ricevitore
  const gtCard: Card = {
    label: 'G_t towards the receiver',
    value: dBi(l.GtDbi),
    note: l.txOnAxis
      ? 'a dipole does not radiate along its axis'
      : s.link.aim === 'max'
        ? 'receiver at the pattern maximum'
        : `${direction(l.dir.theta, l.dir.phi)} · ${dB(l.GtDbi - l.GDbi)} from the maximum`,
    tone: l.Gt === 0 ? 'bad' : '',
    formula: {
      expr: 'G_t(θ_r, φ_r) = G·|F(θ_r, φ_r)|² / |F|²_max',
      sub: `${l.G.toFixed(3)}·(${l.Fratio.toFixed(3)})² = ${l.Gt.toFixed(3)} → ${dBi(l.GtDbi)}`,
      source: 'Definition of D (lecture slides, p. 38) and G = η_rad D (Balanis §2.9)',
    },
  };

  // Ricevitore verso il trasmettitore
  const r = l.rx;
  const grCard: Card =
    r.kind === 'custom'
      ? {
          label: 'G_r towards the transmitter',
          value: dBi(r.GDbi),
          note: 'user input, assumed aligned',
          formula: { expr: 'G_r given', sub: 'no pattern: the receiver is assumed to point at the transmitter', source: 'User input' },
        }
      : {
          label: 'G_r towards the transmitter',
          value: dBi(r.GDbi),
          note:
            r.kind === 'isotropic'
              ? 'isotropic: same in all directions'
              : `axis at ${Math.round(rad2deg(Math.acos(Math.min(1, Math.abs(r.cosAxis!)))))}° from the line of sight`,
          tone: r.G === 0 ? 'bad' : '',
          formula: {
            expr: 'G_r = D_el·|f(α_r)|²,  cos α_r = â_r · r̂  (η_rad = 1)',
            sub: `${r.D!.toFixed(3)}·(${r.f!.toFixed(3)})² = ${r.G.toFixed(3)} → ${dBi(r.GDbi)}${r.kind === 'isotropic' ? '' : `  (cos α_r = ${num(Math.abs(r.cosAxis!), 3)})`}`,
            source: 'Element pattern (Balanis §4.2, §4.6), reciprocity',
          },
        };

  // Polarizzazione
  const plfDb = 10 * Math.log10(l.plf);
  const plfCard: Card = {
    label: 'Polarization loss factor',
    value: l.plfDefined ? l.plf.toFixed(3) : '1 (assumed)',
    note: !l.plfDefined
      ? s.element === 'isotropic' && r.kind !== 'custom'
        ? 'isotropic transmitter: polarization undefined'
        : 'polarization undefined: assumed matched'
      : l.plf < 1e-9
        ? 'orthogonal polarizations'
        : dB(plfDb),
    tone: l.plfDefined && l.plf < 1e-9 ? 'bad' : l.plfDefined && l.plf < 0.999 ? 'warn' : '',
    formula: {
      expr: 'PLF = |ê_t · ê_r|² = cos²ψ_p,  ê = component of the dipole axis ⟂ r̂',
      sub: l.plfDefined
        ? `cos ψ_p = ${Math.abs(l.plfCos!).toFixed(3)} → PLF = ${l.plf.toFixed(3)} = ${dB(plfDb)}`
        : 'requires a dipole at both ends',
      source: 'Balanis §2.12.2 (linear polarizations)',
    },
  };

  const prFinite = Number.isFinite(l.PrDbm);
  return {
    id: 'link',
    tab: 'Link budget',
    title: `Gain and link budget · f = ${s.link.fMHz} MHz, λ = ${fmtLength(l.lambda)}`,
    cards: [
      {
        label: 'Maximum gain G',
        value: `${num(l.GDbi, 2)} dBi`,
        note: `G = η·D = ${eta.toFixed(2)} × D`,
        formula: { expr: 'G = η_rad · D', sub: `${eta.toFixed(2)}·${D.toFixed(3)} = ${l.G.toFixed(3)} → ${num(l.GDbi, 2)} dBi`, source: 'Balanis §2.9' },
      },
      gtCard,
      grCard,
      plfCard,
      {
        label: 'Effective area A_eq',
        value: `${l.AeqLambda2.toPrecision(3)} λ²`,
        note: `λ²G/(4π) = ${fmtArea(l.Aeq)}`,
        formula: { expr: 'A_eq = λ² G / (4π)', sub: `${l.G.toFixed(3)}/(4π)·λ² = ${l.AeqLambda2.toPrecision(3)} λ² = ${fmtArea(l.Aeq)}`, source: 'Balanis §2.15 (matched, co-polarized)' },
      },
      {
        label: 'Radiation resistance',
        value: l.Rrad === null ? '—' : `${l.Rrad.toPrecision(3)} Ω`,
        note: l.RradNote,
        formula: { expr: 'R_rad = 4π η₀ C²/D,  with r|E| = η₀|I|·C·F', sub: rradSub, source: 'Balanis §4.2 and §4.6, from the field constant C' },
      },
      {
        label: 'Free-space path loss',
        value: `${l.fsplDb.toFixed(1)} dB`,
        note: `(4πR/λ)² at R = ${fmtLength(R)}`,
        formula: { expr: 'L = 20 log₁₀(4πR/λ)', sub: `20 log₁₀(4π·${fmtLength(R)} / ${fmtLength(l.lambda)}) = ${l.fsplDb.toFixed(2)} dB`, source: 'Balanis §2.17' },
      },
      {
        label: 'Received power P_r',
        value: prFinite ? `${num(l.PrDbm, 1)} dBm` : 'none',
        note: tooClose ? 'Friis holds only in the far field' : 'Friis equation',
        tone: !prFinite ? 'bad' : tooClose ? 'warn' : '',
        formula: {
          expr: 'P_r/P_t = G_t G_r PLF (λ/4πR)²  →  P_r = P_t + G_t + G_r + 10 log₁₀ PLF − L  [dB]',
          sub: prFinite
            ? `${num(s.link.PtDbm, 1)} + ${num(l.GtDbi, 2)} + ${num(r.GDbi, 2)} + (${num(plfDb, 2)}) − ${l.fsplDb.toFixed(2)} = ${num(l.PrDbm, 1)} dBm`
            : 'one factor is zero (pattern null or orthogonal polarizations): P_r = 0',
          source: 'Balanis §2.17 (Friis with polarization mismatch)',
        },
      },
      {
        label: 'Maximum range R_max',
        value: l.Rmax > 0 ? fmtLength(l.Rmax) : 'none',
        note:
          l.Rmax <= 0
            ? 'one factor is zero'
            : l.Rmax < l.nearLimit
              ? 'falls in the near field: Friis not valid'
              : `margin at R: ${l.marginDb >= 0 ? '+' : ''}${num(l.marginDb, 1)} dB`,
        tone: l.Rmax <= 0 ? 'bad' : l.Rmax < l.nearLimit ? 'warn' : l.marginDb < 0 ? 'warn' : 'ok',
        text: l.Rmax <= 0,
        formula: {
          expr: 'P_r(R_max) = P_min  →  R_max = (λ/4π)·10^((P_t + G_t + G_r + 10 log₁₀ PLF − P_min)/20)',
          sub:
            l.Rmax > 0
              ? `(${fmtLength(l.lambda)}/4π)·10^((${num(s.link.PtDbm, 1)} + ${num(l.GtDbi, 2)} + ${num(r.GDbi, 2)} + (${num(plfDb, 2)}) −(${num(l.PminDbm, 1)}))/20) = ${fmtLength(l.Rmax)}`
              : 'P_r = 0 at any distance',
          source: 'Friis equation solved for R (Balanis §2.17); −20 dB per decade',
        },
      },
      {
        label: 'Far-field condition',
        value: tooClose ? 'not satisfied' : 'satisfied',
        note: `requires R ≥ 2D²/λ = ${fmtLength(l.farField)} and R ≫ λ (D = ${fmtLength(l.size)})`,
        tone: tooClose ? 'warn' : 'ok',
        text: true,
        formula: {
          expr: 'R ≥ 2D²/λ  and  R ≫ λ  (D = largest antenna dimension)',
          sub: `2·(${fmtLength(l.size)})² / ${fmtLength(l.lambda)} = ${fmtLength(l.farField)}`,
          source: 'Fraunhofer region (Balanis ch. 2)',
        },
      },
    ],
  };
}

const ELEMENT_NAME: Record<ElementId, string> = { isotropic: 'Isotropic', hertzian: 'Hertzian dipole', halfWave: 'λ/2 dipole' };
const TAPER_NAME = { uniform: 'uniform', binomial: 'binomial', chebyshev: 'Chebyshev' } as const;

/** Descrizione compatta di una configurazione, per il confronto A/B. */
export function describeState(s: AppState): string {
  const el = `${ELEMENT_NAME[s.element]}${s.element === 'isotropic' ? '' : ` (${s.elementAxis})`}`;
  const taper = s.taper.kind === 'chebyshev' ? `Chebyshev −${s.taper.sllDb} dB` : TAPER_NAME[s.taper.kind];
  if (s.mode === 'linear') {
    const l = s.linear;
    return `${el} · linear N = ${l.N}, d = ${l.dOverLambda.toFixed(2)}λ, ${l.axis} axis, α = ${l.alphaMaxDeg}° · ${taper}`;
  }
  if (s.mode === 'planar') {
    const p = s.planar;
    return `${el} · planar ${p.M}×${p.N}, d = ${p.dx.toFixed(2)}/${p.dy.toFixed(2)}λ, (θ₀, φ₀) = (${p.theta0Deg}°, ${p.phi0Deg}°) · ${taper}`;
  }
  return `${el}, isolated`;
}

/** Confronto tra la configurazione fissata (A) e quella attuale (B). */
export function compareCards(a: AntennaResult, b: AntennaResult, label: string): CardGroup {
  const dDb = b.dBi - a.dBi;
  const hp = (pl: PrincipalPlane): Card => {
    const fa = a.hasPeak[pl] ? fmtDeg(a.hpbw[pl]) : '—';
    const fb = b.hasPeak[pl] ? fmtDeg(b.hpbw[pl]) : '—';
    return { label: `HPBW ${pl}: A → current`, value: `${fa} → ${fb}`, text: true, formula: { expr: HPBW_EXPR, source: 'Definition of HPBW' } };
  };
  return {
    id: 'compare',
    tab: 'Comparison',
    title: `Comparison with reference A · ${label}`,
    cards: [
      { label: 'D: A → current', value: `${a.D.toFixed(2)} → ${b.D.toFixed(2)}`, text: true, formula: { expr: D_EXPR, source: SRC_D } },
      {
        label: 'Directivity change',
        value: `${dDb >= 0 ? '+' : '−'}${Math.abs(dDb).toFixed(2)} dB`,
        tone: Math.abs(dDb) < 0.005 ? '' : dDb > 0 ? 'ok' : 'warn',
        formula: { expr: 'ΔD = 10 log₁₀(D_current / D_A)', sub: `10 log₁₀(${b.D.toFixed(3)}/${a.D.toFixed(3)}) = ${num(dDb, 2)} dB`, source: 'Definition of dB' },
      },
      { label: 'Direction of maximum (A)', value: a.omni ? 'all directions' : direction(a.thetaMax, a.phiMax), text: true, formula: { expr: '(θ, φ) where |F_A| is maximum', source: 'Numerical search' } },
      hp('xz'),
      hp('yz'),
      hp('xy'),
    ],
  };
}

/**
 * I quattro numeri in cima alla pagina: D, la HPBW del piano più significativo (il piano E se
 * passa per il massimo, altrimenti il primo che ci passa), la direzione del massimo e, per un
 * array, i grating lobe; per un elemento isolato la potenza ricevuta.
 */
export function keyFigures(ant: AntennaResult, lin: LinearResult | null, pla: PlanarResult | null, link: LinkResult, s: AppState): Card[] {
  const single = !lin && !pla;
  const order: PrincipalPlane[] = s.element === 'isotropic' ? ['xz', 'yz', 'xy'] : [ehPlanes(s.elementAxis).E, ...(['xz', 'yz', 'xy'] as const)];
  const pl = order.find((p) => ant.hasPeak[p] && ant.hpbw[p] !== null) ?? null;
  const tag = pl ? planeTag(pl, s.element, s.elementAxis) : '';
  const hp: Card = pl
    ? { label: `HPBW, ${pl} plane${tag ? ` (${tag})` : ''}`, value: fmtDeg(ant.hpbw[pl]) }
    : { label: 'HPBW', value: '—', note: ant.omni ? 'no −3 dB point' : 'maximum not in a principal plane' };
  const cards: Card[] = [
    { label: 'Directivity', value: `${num(ant.dBi, 2)} dBi`, note: `D = ${ant.D.toFixed(ant.D < 100 ? 2 : 1)}` },
    hp,
    { label: 'Direction of maximum', value: ant.omni ? 'all directions' : direction(ant.thetaMax, ant.phiMax), text: true },
  ];
  if (single) {
    const ok = Number.isFinite(link.PrDbm);
    cards.push({
      label: 'Received power',
      value: ok ? `${num(link.PrDbm, 1)} dBm` : 'none',
      note: `at ${fmtLength(s.link.distance)}, ${s.link.fMHz} MHz`,
      tone: ok ? '' : 'bad',
    });
  } else {
    const gl = lin ? linearCards(lin, s.taper) : planarCards(pla!, s.taper);
    cards.push(gl.cards.find((c) => c.label === 'Grating lobes')!);
  }
  return cards.map(({ formula: _f, ...c }) => c);
}
