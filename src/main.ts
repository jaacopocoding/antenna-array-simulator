import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import './style.css';
import type { PrincipalPlane } from './physics/parameters';
import { mountControls, type AppState } from './ui/controls/controls';
import { renderKeyFigures, renderMetrics, isFormulaOpen, type CardGroup, type FormulaView } from './ui/metrics';
import { load, save } from './ui/storage';
import {
  buildModel,
  computeAntenna,
  computeLink,
  linkSweep,
  computeWave,
  computeLinear,
  computePlanar,
  PLANES,
  ResultCache,
  type AntennaResult,
  type LinearResult,
  type Model,
  type PlanarResult,
  type Quality,
} from './ui/model';
import { renderPattern3d, resetView3d, zoom3d } from './ui/plots/pattern3d';
import { renderPolarCut } from './ui/plots/polar';
import { renderPsiSpace } from './ui/plots/psiSpace';
import { renderLinkBudget } from './ui/plots/linkBudget';
import { renderUvMap } from './ui/plots/uvMap';
import { antennaCards, compareCards, describeState, keyFigures, linearCards, linkCards, planarCards, planeTag } from './ui/summary';
import { WaveView, type WaveMode } from './ui/plots/wave';
import type { Ghost } from './ui/plots/polar';
import { downloadPlotPng, downloadText } from './ui/download';
import { cardsCsv, cutsCsv, uvCsv } from './ui/export';
import { DEFAULT_STATE } from './ui/presets';
import { onThemeChange, readTheme } from './ui/theme';

const $ = (id: string) => document.getElementById(id)!;

let state: AppState = structuredClone(DEFAULT_STATE);

/** Configurazione fissata per il confronto A/B. */
let pinned: { label: string; ant: AntennaResult } | null = null;

/** Ultimi risultati disegnati: servono all'export. */
let last: { ant: AntennaResult; groups: CardGroup[]; uv: { u: number[]; v: number[]; z: (number | null)[][] } | null } | null = null;

// I calcoli dipendono da elemento e array: la scala cambia solo il disegno.
/** Formule aperte nelle card; "tutte" resta tra una visita e l'altra. */
const formulas: FormulaView = { all: load('antenna.formulas') === '1', toggled: new Set() };
/** Scheda delle metriche aperta (resta tra una visita e l'altra). */
let activeTab = load('antenna.tab') ?? 'antenna';
$('all-formulas').setAttribute('aria-pressed', String(formulas.all));

const antennaCache = new ResultCache<AntennaResult>();
const linearCache = new ResultCache<LinearResult>();
const planarCache = new ResultCache<PlanarResult>();

/** Posizioni indicative degli elementi nel grafico 3D (la scala del grafico è il pattern, non i metri). */
function elementMarkers(m: Model) {
  if (m.linear && m.linear.N > 1) {
    const N = m.linear.N;
    const step = Math.min(0.14, 1.5 / (N - 1));
    const c = Array.from({ length: N }, (_, n) => (n - (N - 1) / 2) * step);
    const zero = c.map(() => 0);
    const ax = m.linear.axis;
    return { x: ax === 'x' ? c : zero, y: ax === 'y' ? c : zero, z: ax === 'z' ? c : zero };
  }
  if (m.planar && m.planar.M * m.planar.N > 1) {
    const { M, N } = m.planar;
    const step = Math.min(0.14, 1.5 / (Math.max(M, N) - 1));
    const x: number[] = [];
    const y: number[] = [];
    for (let i = 0; i < M; i++) {
      for (let j = 0; j < N; j++) {
        x.push((i - (M - 1) / 2) * step);
        y.push((j - (N - 1) / 2) * step);
      }
    }
    return { x, y, z: x.map(() => 0) };
  }
  return null;
}

function render(q: Quality): void {
  const m = buildModel(state);
  const ant = antennaCache.get(m.key, q, () => computeAntenna(m.pattern, q));
  const lin = m.linear ? linearCache.get(m.key, q, () => computeLinear(m.linear!, state.linear.alphaMaxDeg, q)) : null;
  const pla = m.planar ? planarCache.get(m.key, q, () => computePlanar(m.planar!, m.pattern, q)) : null;

  const theme = readTheme();
  const scale = { scale: state.scale, rangeDb: state.rangeDb };
  const single = state.mode === 'none';
  const axis = state.elementAxis;

  const groups: CardGroup[] = [
    {
      id: 'antenna',
      tab: single ? 'Element' : 'Full antenna',
      title: single ? 'Single element' : 'Full antenna (element × AF)',
      cards: antennaCards(ant, state.element, axis, single),
    },
  ];
  if (lin) groups.push(linearCards(lin, state.taper));
  if (pla) groups.push(planarCards(pla, state.taper));
  const link = computeLink(ant, m.pattern, state);
  groups.push(linkCards(link, state));
  if (pinned) groups.push(compareCards(pinned.ant, ant, pinned.label));
  renderMetrics($('metric-tabs'), $('metrics'), groups, formulas, activeTab);
  renderKeyFigures($('key'), keyFigures(ant, lin, pla, link, state));
  last = { ant, groups, uv: pla ? pla.uv : null };
  $('ab-legend').hidden = !pinned;
  if (q === 'full') updateWave(m);

  const ghosts = (pl: PrincipalPlane): Ghost[] =>
    pinned ? [{ name: 'A (reference)', cut: pinned.ant.cuts[pl], peak: pinned.ant.peak, color: theme.muted }] : [];
  for (const pl of PLANES as PrincipalPlane[]) {
    renderPolarCut($(`polar-${pl}`), ant.cuts[pl], ant.peak, scale, theme, ghosts(pl));
    $(`tag-${pl}`).textContent = planeTag(pl, state.element, axis);
  }
  renderPattern3d($('plot3d'), ant.sphere, ant.cuts, ant.peak, scale, theme, elementMarkers(m), state.element === 'isotropic' ? null : axis, {
    r: link.dir.r,
    axis: link.rx.axis,
  });

  renderLinkBudget($('link-plot'), linkSweep(link, state.link.distance), link, state.link.distance, theme);

  $('psi-panel').hidden = !lin;
  if (lin) renderPsiSpace($('psi'), lin.arr, theme);

  $('uv-panel').hidden = !pla;
  if (pla) {
    renderUvMap(
      $('uv'),
      { ...pla.uv, peak: ant.peak, steer: { u: pla.u0, v: pla.v0 }, gratingLobes: pla.gratingLobes },
      scale,
      theme,
    );
  }
}

// Mentre si trascina uno slider: un disegno per frame su griglia rada; a riposo, griglia fine.
const FULL_DELAY_MS = 250;
let pending = false;
let fullTimer: number | undefined;
function schedule(): void {
  window.clearTimeout(fullTimer);
  if (!pending) {
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      render('draft');
    });
  }
  fullTimer = window.setTimeout(() => render('full'), FULL_DELAY_MS);
}

// ---------------------------------------------------------------------------------------------
// Onda animata: i fasori si ricalcolano solo a riposo (qualità full) e solo se il pannello è visibile.

const wave = new WaveView($('wave'));
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let waveVisible = false;
let waveKey = '';
let wavePausedByUser = reducedMotion;
const waveCache = new ResultCache<ReturnType<typeof computeWave>>();

function syncWaveButton(): void {
  $('wave-play').textContent = wave.isPlaying ? 'Pause' : 'Play';
}

function updateWave(m: Model): void {
  if (!waveVisible) return;
  const key = `${m.key}|${state.planar.phi0Deg}`;
  if (key !== waveKey) {
    waveKey = key;
    wave.set(waveCache.get(key, 'full', () => computeWave(m, state)), readTheme());
  }
  if (!wavePausedByUser) wave.play();
  syncWaveButton();
}

new IntersectionObserver((entries) => {
  waveVisible = entries.some((e) => e.isIntersecting);
  if (waveVisible) updateWave(buildModel(state));
  else wave.pause();
  syncWaveButton();
}).observe($('wave'));

// Zoom del 3D: ogni clic avvicina o allontana del 25%.
$('zoom-in').addEventListener('click', () => zoom3d($('plot3d'), 1 / 1.25));
$('zoom-out').addEventListener('click', () => zoom3d($('plot3d'), 1.25));
$('view-reset').addEventListener('click', () => resetView3d($('plot3d')));

$('wave-play').addEventListener('click', () => {
  if (wave.isPlaying) {
    wave.pause();
    wavePausedByUser = true;
  } else {
    wavePausedByUser = false;
    wave.play();
  }
  syncWaveButton();
});
$('wave-mode').addEventListener('change', (ev) => {
  wave.setMode((ev.target as HTMLInputElement).value as WaveMode);
  syncWaveButton();
});

// ---------------------------------------------------------------------------------------------
// Formule accanto ai valori: "ƒ" su ogni card, oppure tutte insieme dal pulsante in alto.
// Si cambia solo la classe della card: niente ricalcolo.

$('metrics').addEventListener('click', (ev) => {
  const b = (ev.target as HTMLElement).closest<HTMLButtonElement>('button[data-formula]');
  if (!b) return;
  const label = b.dataset.formula!;
  if (!formulas.toggled.delete(label)) formulas.toggled.add(label);
  const open = isFormulaOpen(formulas, label);
  b.closest('.metric')!.classList.toggle('show-formula', open);
  b.setAttribute('aria-expanded', String(open));
});
$('all-formulas').addEventListener('click', (ev) => {
  formulas.all = !formulas.all;
  formulas.toggled.clear();
  (ev.currentTarget as HTMLElement).setAttribute('aria-pressed', String(formulas.all));
  save('antenna.formulas', formulas.all ? '1' : '0');
  render('full');
});

// Schede delle metriche: clic o frecce sinistra/destra. Cambia solo la vista, niente ricalcolo.
const selectTab = (id: string, focus = false) => {
  activeTab = id;
  save('antenna.tab', id);
  if (!last) return;
  renderMetrics($('metric-tabs'), $('metrics'), last.groups, formulas, activeTab);
  if (focus) $('metric-tabs').querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
};
$('metric-tabs').addEventListener('click', (ev) => {
  const b = (ev.target as HTMLElement).closest<HTMLButtonElement>('button[data-tab]');
  if (b) selectTab(b.dataset.tab!);
});
$('metric-tabs').addEventListener('keydown', (ev) => {
  if (ev.key !== 'ArrowRight' && ev.key !== 'ArrowLeft') return;
  const tabs = [...$('metric-tabs').querySelectorAll<HTMLButtonElement>('button[data-tab]')];
  const i = tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true');
  const next = tabs[(i + (ev.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
  if (next) selectTab(next.dataset.tab!, true);
  ev.preventDefault();
});

// ---------------------------------------------------------------------------------------------
// Confronto A/B

$('pin-a').addEventListener('click', () => {
  const m = buildModel(state);
  pinned = { label: describeState(state), ant: antennaCache.get(m.key, 'full', () => computeAntenna(m.pattern, 'full')) };
  $('unpin-a').hidden = false;
  render('full');
});
$('unpin-a').addEventListener('click', () => {
  pinned = null;
  $('unpin-a').hidden = true;
  render('full');
});

// Export: un solo ascoltatore per tutti i pulsanti con data-png / data-csv.
document.addEventListener('click', (ev) => {
  const b = (ev.target as HTMLElement).closest<HTMLButtonElement>('button[data-png], button[data-csv]');
  if (!b || !last) return;
  if (b.dataset.png) {
    void downloadPlotPng($(b.dataset.png), b.dataset.png, readTheme().panel);
    return;
  }
  switch (b.dataset.csv) {
    case 'cuts':
      return downloadText('principal-cuts.csv', cutsCsv(last.ant.cuts, last.ant.peak));
    case 'uv':
      if (last.uv) downloadText('uv-map.csv', uvCsv(last.uv.u, last.uv.v, last.uv.z, last.ant.peak));
      return;
    case 'metrics':
      return downloadText('parameters.csv', cardsCsv(last.groups));
  }
});

mountControls($('controls'), state, (s) => {
  state = s;
  schedule();
});
onThemeChange(() => render('full'));
render('full');
