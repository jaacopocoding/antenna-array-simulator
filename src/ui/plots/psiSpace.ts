// Spazio ψ: F_N(ψ) sull'asse reale, con il visible range evidenziato (slide Arrays p.35, 41, 44).
import Plotly from 'plotly.js-dist-min';
import { afValue, gratingLobes, visibleRange, type LinearArray } from '../../physics/arrayFactor';
import { linspace } from '../../physics/grid';
import type { Theme } from '../theme';

export function renderPsiSpace(el: HTMLElement, a: LinearArray, t: Theme): void {
  const [v0, v1] = visibleRange(a);
  const PI = Math.PI;
  // Finestra: almeno ±3π, allargata per contenere tutto il visible range con un po' di margine.
  const lo = Math.min(-3 * PI, v0 - 0.5 * PI);
  const hi = Math.max(3 * PI, v1 + 0.5 * PI);
  const psi = linspace(lo, hi, 4001);
  const F = psi.map((p) => afValue(p, a));
  const gl = gratingLobes(a);

  const data = [
    {
      type: 'scatter',
      mode: 'lines',
      x: psi.map((p) => p / PI),
      y: F,
      line: { color: t.text, width: 1.8 },
      hovertemplate: 'ψ = %{x:.3f}π<br>F<sub>N</sub> = %{y:.3f}<extra></extra>',
    },
    {
      type: 'scatter',
      mode: 'markers',
      x: [0],
      y: [1],
      marker: { color: t.accent, size: 9 },
      hovertemplate: 'Main lobe (ψ = 0)<extra></extra>',
    },
    {
      type: 'scatter',
      mode: 'markers',
      x: gl.map((p) => p / PI),
      y: gl.map(() => 1),
      marker: { color: t.danger, size: 11, symbol: 'x' },
      hovertemplate: 'Grating lobe (ψ = %{x:.0f}π)<extra></extra>',
    },
  ];

  const layout = {
    paper_bgcolor: 'rgba(0,0,0,0)',
    plot_bgcolor: 'rgba(0,0,0,0)',
    font: { color: t.text, family: t.font, size: 12 },
    margin: { l: 44, r: 16, t: 10, b: 40 },
    showlegend: false,
    xaxis: {
      title: { text: 'ψ / π' },
      range: [lo / PI, hi / PI],
      dtick: 1,
      gridcolor: t.grid,
      zeroline: false,
      color: t.muted,
    },
    yaxis: { title: { text: 'F<sub>N</sub>(ψ)' }, range: [0, 1.08], dtick: 0.25, gridcolor: t.grid, zeroline: false, color: t.muted },
    shapes: [
      {
        type: 'rect',
        xref: 'x',
        yref: 'paper',
        x0: v0 / PI,
        x1: v1 / PI,
        y0: 0,
        y1: 1,
        fillcolor: t.accent,
        opacity: 0.12,
        line: { width: 0 },
        layer: 'below',
      },
      ...[v0, v1].map((v) => ({
        type: 'line',
        xref: 'x',
        yref: 'paper',
        x0: v / PI,
        x1: v / PI,
        y0: 0,
        y1: 1,
        line: { color: t.accent, width: 1.5, dash: 'dash' },
      })),
      {
        type: 'line',
        xref: 'x',
        yref: 'paper',
        x0: a.phase / PI,
        x1: a.phase / PI,
        y0: 0,
        y1: 1,
        line: { color: t.muted, width: 1, dash: 'dot' },
      },
    ],
    annotations: [
      {
        x: (v0 + v1) / 2 / PI,
        y: 1.06,
        xref: 'x',
        yref: 'y',
        text: 'visible range',
        showarrow: false,
        font: { color: t.accent, size: 11 },
      },
    ],
  };

  void Plotly.react(el, data as Plotly.Data[], layout as unknown as Partial<Plotly.Layout>, {
    displayModeBar: false,
    responsive: true,
  });
}
