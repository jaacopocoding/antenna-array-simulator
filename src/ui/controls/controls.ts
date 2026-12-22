// Pannello dei controlli: preset, elemento, array (nessuno / lineare / planare), taper, collegamento, scala.
import { ELEMENTS, type ElementId } from '../../physics/elements';
import type { Axis } from '../../physics/grid';
import type { Scale } from '../plots/scale';
import { applyPreset, PRESETS } from '../presets';
import { mathHtml } from '../metrics';
import { load, save } from '../storage';

export type ArrayMode = 'none' | 'linear' | 'planar';
export type TaperKind = 'uniform' | 'binomial' | 'chebyshev';
/** Antenna ricevente: un guadagno fisso (supposto allineato) oppure un elemento orientabile. */
export type RxKind = 'custom' | ElementId;

export interface AppState {
  element: ElementId;
  elementAxis: Axis;
  /** Lunghezza del dipolo hertziano L/λ: non cambia il pattern, serve per R_rad e campo lontano. */
  hertzLOverLambda: number;
  mode: ArrayMode;
  linear: { N: number; dOverLambda: number; axis: Axis; alphaMaxDeg: number };
  planar: { M: number; N: number; dx: number; dy: number; theta0Deg: number; phi0Deg: number };
  taper: { kind: TaperKind; sllDb: number };
  /**
   * Collegamento in spazio libero: f [MHz], R [m], P_t [dBm], efficienza di radiazione.
   * Il ricevitore sta nella direzione (θ_r, φ_r) vista dal trasmettitore, o sul suo massimo;
   * è un guadagno fisso G_r [dBi] o un elemento con asse nella direzione (θ_d, φ_d).
   */
  link: {
    fMHz: number;
    distance: number;
    PtDbm: number;
    /** Sensibilità del ricevitore [dBm]: sotto questa potenza il collegamento non funziona. */
    PminDbm: number;
    GrDbi: number;
    etaRad: number;
    aim: 'max' | 'manual';
    thetaRDeg: number;
    phiRDeg: number;
    rx: RxKind;
    rxThetaDeg: number;
    rxPhiDeg: number;
  };
  scale: Scale;
  rangeDb: number;
}

/** Descrizione di uno slider: chiave nello stato, etichetta, limiti, formattazione. */
interface SliderSpec {
  id: string;
  label: string;
  min: number;
  max: number;
  step: number;
  get: (s: AppState) => number;
  set: (s: AppState, v: number) => void;
  fmt: (v: number) => string;
}

const deg = (v: number) => `${v}°`;
const f2 = (v: number) => v.toFixed(2);
const int = (v: number) => String(v);

const SLIDERS: SliderSpec[] = [
  { id: 'lin-n', label: 'N', min: 1, max: 32, step: 1, get: (s) => s.linear.N, set: (s, v) => (s.linear.N = v), fmt: int },
  { id: 'lin-d', label: 'd/λ', min: 0.05, max: 1.5, step: 0.05, get: (s) => s.linear.dOverLambda, set: (s, v) => (s.linear.dOverLambda = v), fmt: f2 },
  { id: 'lin-alpha', label: 'α<sub>max</sub>', min: 0, max: 180, step: 1, get: (s) => s.linear.alphaMaxDeg, set: (s, v) => (s.linear.alphaMaxDeg = v), fmt: deg },
  { id: 'pl-m', label: 'M (x)', min: 1, max: 24, step: 1, get: (s) => s.planar.M, set: (s, v) => (s.planar.M = v), fmt: int },
  { id: 'pl-n', label: 'N (y)', min: 1, max: 24, step: 1, get: (s) => s.planar.N, set: (s, v) => (s.planar.N = v), fmt: int },
  { id: 'pl-dx', label: 'd<sub>x</sub>/λ', min: 0.05, max: 1.5, step: 0.05, get: (s) => s.planar.dx, set: (s, v) => (s.planar.dx = v), fmt: f2 },
  { id: 'pl-dy', label: 'd<sub>y</sub>/λ', min: 0.05, max: 1.5, step: 0.05, get: (s) => s.planar.dy, set: (s, v) => (s.planar.dy = v), fmt: f2 },
  { id: 'pl-theta', label: 'θ<sub>0</sub>', min: 0, max: 90, step: 1, get: (s) => s.planar.theta0Deg, set: (s, v) => (s.planar.theta0Deg = v), fmt: deg },
  { id: 'pl-phi', label: 'φ<sub>0</sub>', min: 0, max: 359, step: 1, get: (s) => s.planar.phi0Deg, set: (s, v) => (s.planar.phi0Deg = v), fmt: deg },
  { id: 'tp-sll', label: 'SLL', min: 15, max: 60, step: 1, get: (s) => s.taper.sllDb, set: (s, v) => (s.taper.sllDb = v), fmt: (v) => `−${v} dB` },
  { id: 'hz-l', label: 'L/λ', min: 0.01, max: 0.1, step: 0.01, get: (s) => s.hertzLOverLambda, set: (s, v) => (s.hertzLOverLambda = v), fmt: f2 },
  { id: 'ln-theta', label: 'θ<sub>r</sub>', min: 0, max: 180, step: 1, get: (s) => s.link.thetaRDeg, set: (s, v) => (s.link.thetaRDeg = v), fmt: deg },
  { id: 'ln-phi', label: 'φ<sub>r</sub>', min: 0, max: 359, step: 1, get: (s) => s.link.phiRDeg, set: (s, v) => (s.link.phiRDeg = v), fmt: deg },
  { id: 'rx-theta', label: 'θ<sub>d</sub>', min: 0, max: 180, step: 1, get: (s) => s.link.rxThetaDeg, set: (s, v) => (s.link.rxThetaDeg = v), fmt: deg },
  { id: 'rx-phi', label: 'φ<sub>d</sub>', min: 0, max: 359, step: 1, get: (s) => s.link.rxPhiDeg, set: (s, v) => (s.link.rxPhiDeg = v), fmt: deg },
  { id: 'ln-eta', label: 'η<sub>rad</sub>', min: 0.05, max: 1, step: 0.05, get: (s) => s.link.etaRad, set: (s, v) => (s.link.etaRad = v), fmt: f2 },
  { id: 'range-db', label: 'Range', min: 10, max: 60, step: 5, get: (s) => s.rangeDb, set: (s, v) => (s.rangeDb = v), fmt: (v) => `${v} dB` },
];

const sliderHtml = (id: string, s: AppState) => {
  const sp = SLIDERS.find((x) => x.id === id)!;
  const v = sp.get(s);
  return `
  <div class="slider">
    <label for="${id}">${sp.label}</label>
    <input id="${id}" type="range" min="${sp.min}" max="${sp.max}" step="${sp.step}" value="${v}" />
    <output id="${id}-out">${sp.fmt(v)}</output>
  </div>`;
};

/** Campi numerici liberi (frequenza, distanza, potenze): niente slider, i valori spaziano su decadi. */
interface NumberSpec {
  id: string;
  label: string;
  unit: string;
  min: number;
  step: string;
  get: (s: AppState) => number;
  set: (s: AppState, v: number) => void;
}

const NUMBERS: NumberSpec[] = [
  { id: 'ln-f', label: 'Frequency f', unit: 'MHz', min: 0.001, step: 'any', get: (s) => s.link.fMHz, set: (s, v) => (s.link.fMHz = v) },
  { id: 'ln-r', label: 'Distance R', unit: 'm', min: 0.001, step: 'any', get: (s) => s.link.distance, set: (s, v) => (s.link.distance = v) },
  { id: 'ln-pt', label: 'Power P<sub>t</sub>', unit: 'dBm', min: -200, step: 'any', get: (s) => s.link.PtDbm, set: (s, v) => (s.link.PtDbm = v) },
  { id: 'ln-pmin', label: 'Sensitivity P<sub>min</sub>', unit: 'dBm', min: -300, step: 'any', get: (s) => s.link.PminDbm, set: (s, v) => (s.link.PminDbm = v) },
  { id: 'ln-gr', label: 'Gain G<sub>r</sub>', unit: 'dBi', min: -50, step: 'any', get: (s) => s.link.GrDbi, set: (s, v) => (s.link.GrDbi = v) },
];

const numberHtml = (sp: NumberSpec, s: AppState) => `
  <label class="number" for="${sp.id}">
    <span>${sp.label}</span>
    <input id="${sp.id}" type="number" min="${sp.min}" step="${sp.step}" value="${sp.get(s)}" inputmode="decimal" />
    <span class="unit">${sp.unit}</span>
  </label>`;

const segmented = (name: string, options: [string, string][], current: string) =>
  `<div class="segmented" style="grid-template-columns: repeat(${options.length}, 1fr)" role="radiogroup">${options
    .map(([v, l]) => `<label><input type="radio" name="${name}" value="${v}" ${v === current ? 'checked' : ''} /><span>${l}</span></label>`)
    .join('')}</div>`;

const AXES: [string, string][] = [
  ['x', 'x'],
  ['y', 'y'],
  ['z', 'z'],
];

export interface ControlsHandle {
  /** Sostituisce lo stato e ridisegna i controlli (senza emettere onChange). */
  set: (s: AppState) => void;
}

export function mountControls(root: HTMLElement, initial: AppState, onChange: (s: AppState) => void): ControlsHandle {
  let state: AppState = structuredClone(initial);
  let presetId = '';

  // Sezioni richiudibili: quelle chiuse restano chiuse anche ridisegnando e tra una visita e l'altra.
  const closed = new Set<string>(['link']);
  try {
    const saved = JSON.parse(load('antenna.closed') ?? 'null') as unknown;
    if (Array.isArray(saved)) {
      closed.clear();
      saved.forEach((x) => typeof x === 'string' && closed.add(x));
    }
  } catch {
    // preferenza illeggibile: si tengono i valori di default
  }
  const openAttr = (id: string) => (closed.has(id) ? '' : 'open');
  // "toggle" non risale il DOM: lo si ascolta in cattura.
  root.addEventListener(
    'toggle',
    (ev) => {
      const d = ev.target as HTMLElement;
      if (!(d instanceof HTMLDetailsElement) || !d.dataset.sec) return;
      if (d.open) closed.delete(d.dataset.sec);
      else closed.add(d.dataset.sec);
      save('antenna.closed', JSON.stringify([...closed]));
    },
    true,
  );

  // Beam scan: il puntamento avanza da solo, avanti e indietro, finché non si tocca un controllo.
  let scan: { kind: 'linear' | 'planar'; timer: number; dir: 1 | -1 } | null = null;
  const SCAN_MS = 50;
  const setSlider = (id: string, v: number) => {
    const sp = SLIDERS.find((x) => x.id === id)!;
    sp.set(state, v);
    q<HTMLInputElement>(`#${id}`).value = String(v);
    q<HTMLOutputElement>(`#${id}-out`).textContent = sp.fmt(v);
  };
  const scanButtons = () =>
    root.querySelectorAll<HTMLButtonElement>('button[data-scan]').forEach((b) => {
      const on = scan?.kind === b.dataset.scan;
      b.setAttribute('aria-pressed', String(on));
      b.innerHTML = on ? 'Stop' : b.dataset.scan === 'planar' ? 'Scan θ<sub>0</sub>' : 'Scan';
    });
  const stopScan = () => {
    if (!scan) return;
    window.clearInterval(scan.timer);
    scan = null;
    scanButtons();
  };
  const startScan = (kind: 'linear' | 'planar') => {
    stopScan();
    const s = { kind, dir: 1 as 1 | -1, timer: 0 };
    s.timer = window.setInterval(() => {
      const [id, lo, hi, step] = kind === 'linear' ? ['lin-alpha', 0, 180, 2] as const : ['pl-theta', 0, 75, 1] as const;
      const cur = kind === 'linear' ? state.linear.alphaMaxDeg : state.planar.theta0Deg;
      let next = cur + s.dir * step;
      if (next >= hi || next <= lo) {
        next = Math.max(lo, Math.min(hi, next));
        s.dir = s.dir === 1 ? -1 : 1;
      }
      setSlider(id, next);
      emit();
    }, SCAN_MS);
    scan = s;
    scanButtons();
  };

  const draw = () => {
    stopScan();
    const elementOptions = Object.values(ELEMENTS)
      .map(
        (e) => `
      <label class="choice">
        <input type="radio" name="element" value="${e.id}" ${e.id === state.element ? 'checked' : ''} />
        <span class="choice-body">
          <span class="choice-title">${e.label}</span>
          <span class="choice-sub">${e.formula}</span>
        </span>
      </label>`,
      )
      .join('');
    const preset = PRESETS.find((p) => p.id === presetId);

    root.innerHTML = `
    <fieldset>
      <legend><label for="preset">Preset</label></legend>
      <select id="preset" class="select">
        <option value="">Custom configuration</option>
        ${PRESETS.map((p) => `<option value="${p.id}" ${p.id === presetId ? 'selected' : ''}>${p.label}</option>`).join('')}
      </select>
      <p class="hint" ${preset ? '' : 'hidden'}>${mathHtml(preset?.note ?? '')}</p>
    </fieldset>
    <details class="section" data-sec="element" ${openAttr('element')}>
      <summary>Element</summary>
      <div class="section-body">
      ${elementOptions}
      <div class="field-row" data-element-axis><span class="field-label">Oriented along</span>${segmented('element-axis', AXES, state.elementAxis)}</div>
      <div data-block="hertz">${sliderHtml('hz-l', state)}</div>
      </div>
    </details>
    <details class="section" data-sec="array" ${openAttr('array')}>
      <summary>Array</summary>
      <div class="section-body">
      ${segmented('mode', [['none', 'None'], ['linear', 'Linear'], ['planar', 'Planar']], state.mode)}
      <div class="array-body" data-block="linear">
        ${sliderHtml('lin-n', state)}
        ${sliderHtml('lin-d', state)}
        <div class="field-row"><span class="field-label">Axis</span>${segmented('lin-axis', AXES, state.linear.axis)}</div>
        ${sliderHtml('lin-alpha', state)}
        <div class="quick quick-3">
          <button type="button" data-alpha="90">Broadside</button>
          <button type="button" data-alpha="0">End-fire</button>
          <button type="button" data-scan="linear" aria-pressed="false">Scan</button>
        </div>
        <p class="hint">α is the angle from the array axis; the progressive phase is φ = −kd cos α<sub>max</sub>.</p>
      </div>
      <div class="array-body" data-block="planar">
        <p class="hint">M×N grid in the xy plane. Steering towards (θ<sub>0</sub>, φ<sub>0</sub>): β<sub>x</sub> = −kd<sub>x</sub> sinθ<sub>0</sub> cosφ<sub>0</sub>, β<sub>y</sub> = −kd<sub>y</sub> sinθ<sub>0</sub> sinφ<sub>0</sub>.</p>
        ${sliderHtml('pl-m', state)}
        ${sliderHtml('pl-n', state)}
        ${sliderHtml('pl-dx', state)}
        ${sliderHtml('pl-dy', state)}
        ${sliderHtml('pl-theta', state)}
        ${sliderHtml('pl-phi', state)}
        <div class="quick">
          <button type="button" data-scan="planar" aria-pressed="false">Scan θ<sub>0</sub></button>
        </div>
      </div>
      </div>
    </details>
    <details class="section" data-sec="taper" data-block="taper" ${openAttr('taper')}>
      <summary>Amplitude taper</summary>
      <div class="section-body">
      ${segmented('taper', [['uniform', 'Uniform'], ['binomial', 'Binomial'], ['chebyshev', 'Chebyshev']], state.taper.kind)}
      <div data-block="sll">${sliderHtml('tp-sll', state)}</div>
      </div>
    </details>
    <details class="section" data-sec="link" ${openAttr('link')}>
      <summary>Link budget (Friis)</summary>
      <div class="section-body">
      <div class="numbers">${NUMBERS.map((n) => numberHtml(n, state)).join('')}</div>
      ${sliderHtml('ln-eta', state)}
      <p class="sub-legend">Receiver as seen from the transmitter</p>
      ${segmented('ln-aim', [['max', 'At the maximum'], ['manual', 'Direction (θ<sub>r</sub>, φ<sub>r</sub>)']], state.link.aim)}
      <div data-block="aim">
        ${sliderHtml('ln-theta', state)}
        ${sliderHtml('ln-phi', state)}
      </div>
      <p class="sub-legend">Receiving antenna</p>
      ${segmented('rx', [['custom', 'Fixed G<sub>r</sub>'], ['isotropic', 'Isotr.'], ['hertzian', 'Hertz.'], ['halfWave', 'λ/2']], state.link.rx)}
      <div data-block="rx-axis">
        <p class="hint">Axis of the receiving dipole along (θ<sub>d</sub>, φ<sub>d</sub>).</p>
        ${sliderHtml('rx-theta', state)}
        ${sliderHtml('rx-phi', state)}
        <div class="quick quick-3">
          <button type="button" data-rx-axis="x">along x</button>
          <button type="button" data-rx-axis="y">along y</button>
          <button type="button" data-rx-axis="z">along z</button>
        </div>
      </div>
      <p class="hint">G<sub>t</sub> = η<sub>rad</sub>·D·|F|²/|F|²<sub>max</sub> towards the receiver. Between two dipoles polarization matters too: PLF = (ê<sub>t</sub>·ê<sub>r</sub>)².</p>
      </div>
    </details>
    <details class="section" data-sec="scale" ${openAttr('scale')}>
      <summary>Scale</summary>
      <div class="section-body">
      ${segmented('scale', [['linear', 'Linear'], ['db', 'dB']], state.scale)}
      <div data-range>${sliderHtml('range-db', state)}</div>
      </div>
    </details>
  `;
    sync();
  };

  const q = <T extends HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  const sync = () => {
    q('[data-range]').classList.toggle('is-disabled', state.scale !== 'db');
    q('[data-element-axis]').classList.toggle('is-disabled', state.element === 'isotropic');
    q('[data-block="hertz"]').hidden = state.element !== 'hertzian';
    q('[data-block="linear"]').hidden = state.mode !== 'linear';
    q('[data-block="planar"]').hidden = state.mode !== 'planar';
    q('[data-block="taper"]').hidden = state.mode === 'none';
    q('[data-block="sll"]').hidden = state.taper.kind !== 'chebyshev';
    q('[data-block="aim"]').hidden = state.link.aim !== 'manual';
    q('[data-block="rx-axis"]').hidden = state.link.rx !== 'hertzian' && state.link.rx !== 'halfWave';
    q('#ln-gr').closest<HTMLElement>('label')!.hidden = state.link.rx !== 'custom';
  };

  const emit = () => {
    sync();
    onChange(structuredClone(state));
  };

  /** Una modifica manuale fa uscire dal preset. */
  const leavePreset = () => {
    if (!presetId) return;
    presetId = '';
    q<HTMLSelectElement>('#preset').value = '';
    q('#preset + .hint').hidden = true;
  };

  root.addEventListener('change', (ev) => {
    const t = ev.target as HTMLElement;
    if (t.id !== 'preset') return;
    presetId = (t as HTMLSelectElement).value;
    if (presetId) state = applyPreset(state, presetId);
    draw();
    onChange(structuredClone(state));
  });

  root.addEventListener('input', (ev) => {
    const t = ev.target as HTMLInputElement;
    if (t.id === 'preset') return;
    stopScan();
    leavePreset();
    switch (t.name) {
      case 'element':
        state.element = t.value as ElementId;
        return emit();
      case 'element-axis':
        state.elementAxis = t.value as Axis;
        return emit();
      case 'mode':
        state.mode = t.value as ArrayMode;
        return emit();
      case 'lin-axis':
        state.linear.axis = t.value as Axis;
        return emit();
      case 'taper':
        state.taper.kind = t.value as TaperKind;
        return emit();
      case 'scale':
        state.scale = t.value as Scale;
        return emit();
      case 'ln-aim':
        state.link.aim = t.value as 'max' | 'manual';
        return emit();
      case 'rx':
        state.link.rx = t.value as RxKind;
        return emit();
    }
    const num = NUMBERS.find((x) => x.id === t.id);
    if (num) {
      const v = Number(t.value);
      // Valori non validi (campo vuoto, frequenza ≤ 0…) vengono ignorati finché non si corregge.
      const ok = t.value !== '' && Number.isFinite(v) && v >= num.min;
      t.classList.toggle('is-invalid', !ok);
      if (!ok) return;
      num.set(state, v);
      return emit();
    }
    const sp = SLIDERS.find((x) => x.id === t.id);
    if (!sp) return;
    const v = Number(t.value);
    sp.set(state, v);
    q<HTMLOutputElement>(`#${sp.id}-out`).textContent = sp.fmt(v);
    emit();
  });

  root.addEventListener('click', (ev) => {
    const sb = (ev.target as HTMLElement).closest<HTMLButtonElement>('button[data-scan]');
    if (sb) {
      const kind = sb.dataset.scan as 'linear' | 'planar';
      if (scan?.kind === kind) stopScan();
      else {
        leavePreset();
        startScan(kind);
      }
      return;
    }
    const rb = (ev.target as HTMLElement).closest<HTMLButtonElement>('button[data-rx-axis]');
    if (rb) {
      // asse x: (90°, 0°), y: (90°, 90°), z: (0°, 0°)
      const a = rb.dataset.rxAxis;
      stopScan();
      leavePreset();
      setSlider('rx-theta', a === 'z' ? 0 : 90);
      setSlider('rx-phi', a === 'y' ? 90 : 0);
      return emit();
    }
    const b = (ev.target as HTMLElement).closest<HTMLButtonElement>('button[data-alpha]');
    if (!b) return;
    stopScan();
    leavePreset();
    state.linear.alphaMaxDeg = Number(b.dataset.alpha);
    q<HTMLInputElement>('#lin-alpha').value = String(state.linear.alphaMaxDeg);
    q<HTMLOutputElement>('#lin-alpha-out').textContent = deg(state.linear.alphaMaxDeg);
    emit();
  });

  draw();
  return {
    set: (s) => {
      state = structuredClone(s);
      draw();
    },
  };
}
