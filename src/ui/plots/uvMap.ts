// Mappa u-v dell'emisfero z ≥ 0: u = sinθ cosφ, v = sinθ sinφ.
// Il cerchio u² + v² = 1 è il bordo del visibile (θ = 90°); i grating lobe sono copie del
// lobo principale spostate di (1/d_x, 1/d_y) e contano solo se cadono dentro il cerchio.
import Plotly from 'plotly.js-dist-min';
import { fieldToDb } from '../../physics/units';
import type { Theme } from '../theme';
import type { ScaleOptions } from './scale';

export interface UvData {
  u: number[];
  v: number[];
  z: (number | null)[][];
  peak: number;
  steer: { u: number; v: number };
  gratingLobes: { u: number; v: number }[];
}

export function renderUvMap(el: HTMLElement, d: UvData, o: ScaleOptions, t: Theme): void {
  const db = o.scale === 'db';
  const z = d.z.map((row) => row.map((x) => (x === null ? null : db ? Math.max(fieldToDb(x / d.peak), -o.rangeDb) : x / d.peak)));
  const circle = Array.from({ length: 181 }, (_, i) => (2 * Math.PI * i) / 180);

  const data: Record<string, unknown>[] = [
    {
      type: 'heatmap',
      x: d.u,
      y: d.v,
      z,
      zmin: db ? -o.rangeDb : 0,
      zmax: db ? 0 : 1,
      colorscale: t.surface,
      colorbar: {
        thickness: 10,
        len: 0.9,
        outlinewidth: 0,
        tickfont: { color: t.muted, size: 10 },
        title: { text: db ? 'dB' : '|E|', font: { color: t.muted, size: 11 } },
      },
      hovertemplate: `u = %{x:.2f}<br>v = %{y:.2f}<br>${db ? '%{z:.1f} dB' : '|E| = %{z:.3f}'}<extra></extra>`,
      hoverongaps: false,
    },
    {
      type: 'scatter',
      mode: 'lines',
      x: circle.map(Math.cos),
      y: circle.map(Math.sin),
      line: { color: t.muted, width: 1.5, dash: 'dot' },
      hoverinfo: 'skip',
    },
    {
      type: 'scatter',
      mode: 'markers',
      x: [d.steer.u],
      y: [d.steer.v],
      marker: { symbol: 'circle-open', size: 14, color: t.accent, line: { width: 2.5 } },
      hovertemplate: 'steering<br>u₀ = %{x:.3f}<br>v₀ = %{y:.3f}<extra></extra>',
    },
  ];
  if (d.gratingLobes.length) {
    data.push({
      type: 'scatter',
      mode: 'markers',
      x: d.gratingLobes.map((g) => g.u),
      y: d.gratingLobes.map((g) => g.v),
      marker: { symbol: 'x-thin-open', size: 14, color: t.danger, line: { width: 3 } },
      hovertemplate: 'grating lobe<br>u = %{x:.3f}<br>v = %{y:.3f}<extra></extra>',
    });
  }

  const axis = {
    range: [-1.05, 1.05],
    zeroline: false,
    gridcolor: t.grid,
    linecolor: t.grid,
    tickfont: { color: t.muted, size: 10 },
    dtick: 0.5,
  };
  const layout = {
    paper_bgcolor: 'rgba(0,0,0,0)',
    plot_bgcolor: 'rgba(0,0,0,0)',
    font: { color: t.text, family: t.font, size: 12 },
    margin: { l: 44, r: 8, t: 8, b: 40 },
    showlegend: false,
    xaxis: { ...axis, title: { text: 'u = sinθ cosφ' } },
    yaxis: { ...axis, title: { text: 'v = sinθ sinφ' }, scaleanchor: 'x', scaleratio: 1 },
  };

  void Plotly.react(el, data as unknown as Plotly.Data[], layout as unknown as Partial<Plotly.Layout>, {
    displayModeBar: false,
    responsive: true,
  });
}
