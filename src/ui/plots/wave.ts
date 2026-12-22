// Onda animata: Re{E e^{jωt}} su un piano che contiene l'array, oppure l'ampiezza |E|.
// I fasori si calcolano una volta per configurazione; l'animazione cambia solo ωt.
import Plotly from 'plotly.js-dist-min';
import { snapshot } from '../../physics/waveField';
import type { Theme } from '../theme';

export interface WaveData {
  coord: number[];
  re: number[][];
  im: number[][];
  /** Etichette degli assi del piano (es. 'x', 'z'). */
  uLabel: string;
  vLabel: string;
  /** Elementi proiettati sul piano (coordinate in λ). */
  markers: { u: number[]; v: number[] };
}

export type WaveMode = 'snapshot' | 'amplitude';

/** Periodo dell'animazione [s]: lento abbastanza da seguire i fronti d'onda. */
const PERIOD_S = 2;
const FRAME_MS = 33;

/**
 * Scala colori: il campo va come 1/R, quindi vicino agli elementi è enorme.
 * Si satura al 97° percentile dell'ampiezza, altrimenti il resto del piano sparisce.
 */
function clipLevel(re: number[][], im: number[][]): number {
  const amps: number[] = [];
  re.forEach((row, i) => row.forEach((r, j) => amps.push(Math.hypot(r, im[i]![j]!))));
  amps.sort((a, b) => a - b);
  return amps[Math.floor(0.97 * (amps.length - 1))] || 1;
}

export class WaveView {
  private data: WaveData | null = null;
  private clip = 1;
  private mode: WaveMode = 'snapshot';
  private playing = false;
  private raf = 0;
  private lastFrame = 0;
  private t0 = performance.now();
  private wt = 0;
  private theme: Theme | null = null;

  constructor(private el: HTMLElement) {}

  set(data: WaveData, theme: Theme): void {
    this.data = data;
    this.theme = theme;
    this.clip = clipLevel(data.re, data.im);
    this.draw(true);
  }

  setMode(m: WaveMode): void {
    this.mode = m;
    this.draw(true);
    if (m === 'amplitude') this.pause();
  }

  get isPlaying(): boolean {
    return this.playing;
  }

  play(): void {
    if (this.playing || this.mode === 'amplitude') return;
    this.playing = true;
    this.t0 = performance.now() - (this.wt / (2 * Math.PI)) * PERIOD_S * 1000;
    const loop = (now: number) => {
      if (!this.playing) return;
      if (now - this.lastFrame >= FRAME_MS) {
        this.lastFrame = now;
        this.wt = (((now - this.t0) / 1000 / PERIOD_S) % 1) * 2 * Math.PI;
        this.draw(false);
      }
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  pause(): void {
    this.playing = false;
    cancelAnimationFrame(this.raf);
  }

  private grid(): number[][] {
    const d = this.data!;
    if (this.mode === 'amplitude') return d.re.map((row, i) => row.map((r, j) => Math.min(Math.hypot(r, d.im[i]![j]!) / this.clip, 1)));
    return d.re.map((row, i) => row.map((r, j) => Math.max(-1, Math.min(1, snapshot(r, d.im[i]![j]!, this.wt) / this.clip))));
  }

  private draw(full: boolean): void {
    if (!this.data || !this.theme) return;
    const z = this.grid();
    if (!full) {
      void Plotly.restyle(this.el, { z: [z] } as unknown as Plotly.Data, [0]);
      return;
    }
    const d = this.data;
    const t = this.theme;
    const amp = this.mode === 'amplitude';
    const data: Record<string, unknown>[] = [
      {
        type: 'heatmap',
        x: d.coord,
        y: d.coord,
        z,
        zmin: amp ? 0 : -1,
        zmax: 1,
        colorscale: amp
          ? t.surface
          : [
              [0, t.cut.xy],
              [0.5, t.panel],
              [1, t.cut.xz],
            ],
        showscale: false,
        hoverinfo: 'skip',
        zsmooth: 'best',
      },
      {
        type: 'scatter',
        mode: 'markers',
        x: d.markers.u,
        y: d.markers.v,
        marker: { color: t.text, size: d.markers.u.length > 60 ? 3 : 5 },
        hoverinfo: 'skip',
      },
    ];
    const axis = {
      zeroline: false,
      showgrid: false,
      linecolor: t.grid,
      tickfont: { color: t.muted, size: 10 },
      range: [d.coord[0], d.coord[d.coord.length - 1]],
    };
    const layout = {
      paper_bgcolor: 'rgba(0,0,0,0)',
      plot_bgcolor: 'rgba(0,0,0,0)',
      font: { color: t.text, family: t.font, size: 12 },
      margin: { l: 44, r: 8, t: 8, b: 40 },
      showlegend: false,
      xaxis: { ...axis, title: { text: `${d.uLabel} / λ` } },
      yaxis: { ...axis, title: { text: `${d.vLabel} / λ` }, scaleanchor: 'x', scaleratio: 1 },
    };
    void Plotly.react(this.el, data as unknown as Plotly.Data[], layout as unknown as Partial<Plotly.Layout>, {
      displayModeBar: false,
      responsive: true,
    });
  }
}
