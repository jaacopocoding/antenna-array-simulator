// Bilancio di collegamento: P_r in funzione della distanza (asse logaritmico), con la sensibilità,
// la portata massima e la zona in cui Friis non vale. Tutto disegnato come tracce in coordinate
// dei dati, perché forme e annotazioni sugli assi logaritmici vogliono log₁₀ dei valori.
import Plotly from 'plotly.js-dist-min';
import type { LinkResult } from '../model';
import { fmtLength } from '../summary';
import type { Theme } from '../theme';

const dbm = (x: number) => `${x.toFixed(1).replace('-', '−')} dBm`;

export function renderLinkBudget(el: HTMLElement, sweep: { R: number[]; Pr: number[] }, l: LinkResult, R: number, t: Theme): void {
  const config = { displayModeBar: false, responsive: true };
  const base = {
    paper_bgcolor: 'rgba(0,0,0,0)',
    plot_bgcolor: 'rgba(0,0,0,0)',
    font: { color: t.text, family: t.font, size: 12 },
    margin: { l: 56, r: 16, t: 10, b: 44 },
    showlegend: false,
  };
  if (!Number.isFinite(l.PrDbm)) {
    // Un fattore vale zero: nessuna curva da disegnare.
    void Plotly.react(el, [], {
      ...base,
      xaxis: { visible: false },
      yaxis: { visible: false },
      annotations: [{ text: 'No received power: G<sub>t</sub>, G<sub>r</sub> or PLF is zero', showarrow: false, xref: 'paper', yref: 'paper', x: 0.5, y: 0.5, font: { color: t.danger, size: 14 } }],
    } as unknown as Partial<Plotly.Layout>, config);
    return;
  }

  const lo = sweep.R[0]!;
  const hi = sweep.R[sweep.R.length - 1]!;
  const yMin = Math.min(...sweep.Pr, l.PminDbm) - 5;
  const yMax = Math.max(...sweep.Pr, l.PminDbm) + 5;
  const near = sweep.R.map((r, i) => (r <= l.nearLimit ? sweep.Pr[i]! : null));
  const far = sweep.R.map((r, i) => (r >= l.nearLimit ? sweep.Pr[i]! : null));
  const lengths = sweep.R.map(fmtLength);

  const data: Record<string, unknown>[] = [
    {
      type: 'scatter', mode: 'lines', name: 'near field',
      x: [lo, l.nearLimit, l.nearLimit, lo], y: [yMin, yMin, yMax, yMax],
      fill: 'toself', fillcolor: t.grid, opacity: 0.5, line: { width: 0 },
      hovertemplate: `R < ${fmtLength(l.nearLimit)}: Friis not valid (2D²/λ, 10λ)<extra></extra>`,
    },
    {
      type: 'scatter', mode: 'lines', name: 'P_r (near field)',
      x: sweep.R, y: near, customdata: lengths,
      line: { color: t.muted, width: 2, dash: 'dot' },
      hovertemplate: 'R = %{customdata}<br>P<sub>r</sub> = %{y:.1f} dBm (Friis not valid)<extra></extra>',
    },
    {
      type: 'scatter', mode: 'lines', name: 'P_r',
      x: sweep.R, y: far, customdata: lengths,
      line: { color: t.text, width: 2 },
      hovertemplate: 'R = %{customdata}<br>P<sub>r</sub> = %{y:.1f} dBm<extra></extra>',
    },
    {
      type: 'scatter', mode: 'lines', name: 'sensitivity',
      x: [lo, hi], y: [l.PminDbm, l.PminDbm],
      line: { color: t.danger, width: 1.5, dash: 'dash' },
      hovertemplate: `Sensitivity P<sub>min</sub> = ${dbm(l.PminDbm)}<extra></extra>`,
    },
    {
      type: 'scatter', mode: 'markers+text', name: 'selected R',
      x: [R], y: [l.PrDbm], text: [`R = ${fmtLength(R)} · ${dbm(l.PrDbm)}`], textposition: 'top right',
      textfont: { color: t.accent }, marker: { color: t.accent, size: 10 },
      hovertemplate: `R = ${fmtLength(R)}<br>P<sub>r</sub> = ${dbm(l.PrDbm)}<extra></extra>`,
    },
  ];
  if (l.Rmax > 0) {
    data.push({
      type: 'scatter', mode: 'markers+text', name: 'R_max',
      x: [l.Rmax], y: [l.PminDbm], text: [`R<sub>max</sub> = ${fmtLength(l.Rmax)}`], textposition: 'bottom left',
      textfont: { color: t.danger }, marker: { color: t.danger, size: 9, symbol: 'diamond' },
      hovertemplate: `Maximum range R<sub>max</sub> = ${fmtLength(l.Rmax)}<extra></extra>`,
    });
  }

  const layout = {
    ...base,
    xaxis: { type: 'log', title: { text: 'distance R [m]' }, range: [Math.log10(lo), Math.log10(hi)], exponentformat: 'power', gridcolor: t.grid, zeroline: false, color: t.muted },
    yaxis: { title: { text: 'P<sub>r</sub> [dBm]' }, range: [yMin, yMax], gridcolor: t.grid, zeroline: false, color: t.muted },
  };
  void Plotly.react(el, data as unknown as Plotly.Data[], layout as unknown as Partial<Plotly.Layout>, config);
}
