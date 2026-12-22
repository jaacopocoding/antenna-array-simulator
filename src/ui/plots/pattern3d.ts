// Diagramma di radiazione 3D: superficie di raggio |E(θ,φ)| con i tagli nei piani principali.
import Plotly from 'plotly.js-dist-min';
import type { Axis, SphereSamples } from '../../physics/grid';
import type { Vec3 } from '../../physics/link';
import type { PlaneCut, PrincipalPlane } from '../../physics/parameters';
import type { Theme } from '../theme';
import { toRadius, type ScaleOptions } from './scale';

/** Le curve dei tagli stanno appena fuori dalla superficie, per non sparire dentro. */
const LIFT = 1.01;

/** Assi cartesiani disegnati dall'origine: la superficie ha raggio massimo 1, il ricevitore sta a 1.2. */
const AXIS_NEG = 1.15;
const AXIS_POS = 1.3;
const AXIS_LABEL = 1.44;
const RANGE = 1.5;
/** La camera si avvicina in proporzione, così la figura resta grande quanto con range ±1.35. */
const K_EYE = 1.35 / RANGE;

// ---------------------------------------------------------------------------------------------
// Camera: la tiene l'app, così rotazione e zoom sopravvivono ai ridisegni (Plotly.react) e si
// possono cambiare dai pulsanti. Lo zoom è la distanza dell'occhio dal centro della scena.

type Xyz = { x: number; y: number; z: number };
type Camera = { eye: Xyz; center: Xyz; up: Xyz };

/** Il campo visivo di Plotly è fissato in verticale: se il pannello è stretto (telefono) l'occhio si allontana. */
const fit = (el: HTMLElement): number => K_EYE * Math.max(1, (0.95 * el.clientHeight) / (el.clientWidth || 1));
const defaultCamera = (el: HTMLElement): Camera => {
  const k = fit(el);
  return { eye: { x: 0.95 * k, y: 0.85 * k, z: 0.55 * k }, center: { x: 0, y: 0, z: 0 }, up: { x: 0, y: 0, z: 1 } };
};
const defaultDist = (el: HTMLElement): number => Math.hypot(0.95, 0.85, 0.55) * fit(el);
/** Limiti dello zoom, in multipli della distanza iniziale. */
const ZOOM_MIN = 0.35;
const ZOOM_MAX = 3;

const cameras = new WeakMap<HTMLElement, Camera>();
const wired = new WeakSet<HTMLElement>();
const cameraOf = (el: HTMLElement): Camera => cameras.get(el) ?? defaultCamera(el);

/** Avvicina (factor < 1) o allontana (factor > 1) l'occhio, lungo la stessa direzione di vista. */
export function zoom3d(el: HTMLElement, factor: number): void {
  const c = cameraOf(el);
  const { eye, center } = c;
  const d = [eye.x - center.x, eye.y - center.y, eye.z - center.z];
  const dist = Math.hypot(d[0]!, d[1]!, d[2]!);
  const next = Math.min(ZOOM_MAX * defaultDist(el), Math.max(ZOOM_MIN * defaultDist(el), dist * factor));
  const k = next / dist;
  const cam: Camera = { ...c, eye: { x: center.x + d[0]! * k, y: center.y + d[1]! * k, z: center.z + d[2]! * k } };
  cameras.set(el, cam);
  void Plotly.relayout(el, { 'scene.camera': cam } as Partial<Plotly.Layout>);
}

/** Torna alla vista iniziale (rotazione e zoom). */
export function resetView3d(el: HTMLElement): void {
  cameras.delete(el);
  void Plotly.relayout(el, { 'scene.camera': defaultCamera(el) } as Partial<Plotly.Layout>);
}

/**
 * Una volta per grafico: ricorda la camera quando l'utente ruota, e zooma col pinch del trackpad
 * (che il browser manda come rotellina con ctrlKey) o con Ctrl/⌘ + rotellina.
 * La rotellina da sola continua a scorrere la pagina.
 */
function wire(el: HTMLElement): void {
  if (wired.has(el)) return;
  wired.add(el);
  (el as unknown as { on: (ev: string, f: (e: Record<string, unknown>) => void) => void }).on('plotly_relayout', (e) => {
    const cam = e['scene.camera'] as Camera | undefined;
    if (cam?.eye) cameras.set(el, { ...defaultCamera(el), ...cam });
  });
  el.addEventListener(
    'wheel',
    (ev) => {
      if (!ev.ctrlKey && !ev.metaKey) return;
      ev.preventDefault();
      ev.stopPropagation();
      zoom3d(el, Math.exp(Math.max(-0.5, Math.min(0.5, ev.deltaY * 0.01))));
    },
    { passive: false, capture: true },
  );
}

/** Assi x, y, z passanti per l'origine: linea, punta a cono sul verso positivo, etichetta oltre la punta. */
function axisTraces(t: Theme): Record<string, unknown>[] {
  const unit: Record<Axis, Vec3> = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
  const out: Record<string, unknown>[] = [];
  for (const a of ['x', 'y', 'z'] as const) {
    const [ux, uy, uz] = unit[a];
    out.push({
      type: 'scatter3d', mode: 'lines', name: `${a} axis`,
      x: [-AXIS_NEG * ux, AXIS_POS * ux], y: [-AXIS_NEG * uy, AXIS_POS * uy], z: [-AXIS_NEG * uz, AXIS_POS * uz],
      line: { color: t.muted, width: 3 }, hoverinfo: 'skip',
    });
    out.push({
      type: 'cone', name: `${a} axis`,
      x: [AXIS_POS * ux], y: [AXIS_POS * uy], z: [AXIS_POS * uz], u: [ux], v: [uy], w: [uz],
      sizemode: 'absolute', sizeref: 0.09, anchor: 'tail',
      colorscale: [[0, t.muted], [1, t.muted]], showscale: false, hoverinfo: 'skip',
    });
    out.push({
      type: 'scatter3d', mode: 'text', name: `${a} axis`,
      // z accanto alla punta: oltre la punta finirebbe fuori dal bordo superiore del grafico.
      ...(a === 'z'
        ? { x: [0], y: [0], z: [AXIS_POS], textposition: 'middle right' }
        : { x: [AXIS_LABEL * ux], y: [AXIS_LABEL * uy], z: [AXIS_LABEL * uz] }),
      text: [`  ${a}`],
      textfont: { color: t.text, size: 17, family: t.font }, hoverinfo: 'skip',
    });
  }
  return out;
}

function cutCurve(cut: PlaneCut, peak: number, o: ScaleOptions) {
  const x: number[] = [];
  const y: number[] = [];
  const z: number[] = [];
  cut.angle.forEach((chi, i) => {
    const r = toRadius(cut.value[i]! / peak, o) * LIFT;
    if (cut.plane === 'xz') {
      x.push(r * Math.sin(chi));
      y.push(0);
      z.push(r * Math.cos(chi));
    } else if (cut.plane === 'yz') {
      x.push(0);
      y.push(r * Math.sin(chi));
      z.push(r * Math.cos(chi));
    } else {
      x.push(r * Math.cos(chi));
      y.push(r * Math.sin(chi));
      z.push(0);
    }
  });
  return { x, y, z };
}

export function renderPattern3d(
  el: HTMLElement,
  s: SphereSamples,
  cuts: Record<PrincipalPlane, PlaneCut>,
  peak: number,
  o: ScaleOptions,
  t: Theme,
  /** Posizioni (indicative) degli elementi dell'array, già in coordinate del grafico. */
  elements: { x: number[]; y: number[]; z: number[] } | null = null,
  /** Asse del dipolo da disegnare (null per l'isotropico). */
  dipole: Axis | null = 'z',
  /** Ricevitore del collegamento: direzione r̂ e asse del suo dipolo (null se non è un dipolo). */
  rx: { r: Vec3; axis: Vec3 | null } | null = null,
): void {
  const X: number[][] = [];
  const Y: number[][] = [];
  const Z: number[][] = [];
  const C: number[][] = [];
  s.theta.forEach((th, i) => {
    const xs: number[] = [], ys: number[] = [], zs: number[] = [], cs: number[] = [];
    s.phi.forEach((ph, j) => {
      const r = toRadius(s.values[i]![j]! / peak, o);
      xs.push(r * Math.sin(th) * Math.cos(ph));
      ys.push(r * Math.sin(th) * Math.sin(ph));
      zs.push(r * Math.cos(th));
      cs.push(r);
    });
    X.push(xs); Y.push(ys); Z.push(zs); C.push(cs);
  });

  // La scatola di Plotly (spigoli lontani, tacche ±1) non aiuta a orientarsi: si nasconde e gli assi
  // si disegnano dall'origine, dove sta l'antenna.
  const axis = { range: [-RANGE, RANGE], visible: false };

  const data: Record<string, unknown>[] = [
    {
      type: 'surface',
      x: X, y: Y, z: Z,
      surfacecolor: C,
      cmin: 0, cmax: 1,
      colorscale: t.surface,
      showscale: false,
      opacity: 0.85,
      hoverinfo: 'skip',
      lighting: { ambient: 0.8, diffuse: 0.45, specular: 0.05, roughness: 0.9 },
      contours: { x: { highlight: false }, y: { highlight: false }, z: { highlight: false } },
    },
  ];

  data.push(...axisTraces(t));

  for (const pl of ['xz', 'yz', 'xy'] as const) {
    data.push({
      type: 'scatter3d', mode: 'lines', name: `${pl} plane`,
      ...cutCurve(cuts[pl], peak, o),
      line: { color: t.cut[pl], width: 5 }, hoverinfo: 'name',
    });
  }

  if (dipole) {
    const seg = (a: Axis) => (dipole === a ? [-0.25, 0.25] : [0, 0]);
    data.push({
      type: 'scatter3d', mode: 'lines', name: `Dipole axis (${dipole})`,
      x: seg('x'), y: seg('y'), z: seg('z'),
      line: { color: t.text, width: 8 }, hoverinfo: 'name',
    });
  }

  if (rx) {
    // Congiungente tratteggiata fino al bordo del grafico, poi il ricevitore (con il suo dipolo).
    const R = 1.2;
    const tip = rx.r.map((c) => c * R);
    data.push({
      type: 'scatter3d', mode: 'lines', name: 'Towards the receiver',
      x: [0, tip[0]], y: [0, tip[1]], z: [0, tip[2]],
      line: { color: t.text, width: 4, dash: 'dash' }, hoverinfo: 'name',
    });
    data.push({
      type: 'scatter3d', mode: 'markers+text', name: 'Receiver',
      x: [tip[0]], y: [tip[1]], z: [tip[2]], text: ['Rx'], textposition: 'top center',
      textfont: { color: t.text }, marker: { color: t.text, size: 4 }, hoverinfo: 'name',
    });
    if (rx.axis) {
      const a = rx.axis.map((c) => c * 0.18);
      data.push({
        type: 'scatter3d', mode: 'lines', name: 'Receiving dipole',
        x: [tip[0]! - a[0]!, tip[0]! + a[0]!], y: [tip[1]! - a[1]!, tip[1]! + a[1]!], z: [tip[2]! - a[2]!, tip[2]! + a[2]!],
        line: { color: t.text, width: 8 }, hoverinfo: 'name',
      });
    }
  }

  if (elements && elements.x.length > 1) {
    data.push({
      type: 'scatter3d', mode: 'markers', name: 'Elements',
      ...elements,
      marker: { color: t.elements, size: elements.x.length > 100 ? 2.5 : 4 },
      hoverinfo: 'name',
    });
  }

  const layout = {
    paper_bgcolor: 'rgba(0,0,0,0)',
    font: { color: t.text, family: t.font },
    margin: { l: 0, r: 0, t: 0, b: 0 },
    showlegend: false,
    uirevision: 'keep-camera',
    scene: {
      aspectmode: 'cube',
      xaxis: axis,
      yaxis: axis,
      zaxis: axis,
      camera: cameraOf(el),
    },
  };

  // scrollZoom disattivato: altrimenti la rotellina sopra il grafico zooma invece di scorrere la pagina.
  void Plotly.react(el, data as unknown as Plotly.Data[], layout as Partial<Plotly.Layout>, {
    displayModeBar: false,
    responsive: true,
    scrollZoom: false,
  }).then(() => wire(el));
}
