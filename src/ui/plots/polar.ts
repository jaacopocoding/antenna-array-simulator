// Diagramma polare di un taglio in un piano principale: xz, yz (angolo θ da +z) oppure xy (angolo φ da +x).
import Plotly from 'plotly.js-dist-min';
import type { PlaneCut } from '../../physics/parameters';
import { rad2deg } from '../../physics/units';
import type { Theme } from '../theme';
import { hoverDb, radialTicks, toRadius, type ScaleOptions } from './scale';

/** Piani verticali: angolo θ da +z (in alto), 0°→180° su un lato e 180°→0° sull'altro. */
const E_TICKS = Array.from({ length: 12 }, (_, i) => i * 30);
const E_TEXT = E_TICKS.map((a) => `${a <= 180 ? a : 360 - a}°`);

/** Angolo da mostrare nell'hover: θ nei piani verticali (ripiegato oltre 180°), φ nel piano xy. */
const hoverAngle = (vertical: boolean, chiDeg: number): number => (vertical && chiDeg > 180 ? 360 - chiDeg : chiDeg);

/** Diagramma di confronto disegnato tratteggiato sotto quello attuale (riferimento A). */
export interface Ghost {
  name: string;
  cut: PlaneCut;
  peak: number;
  color: string;
}

export function renderPolarCut(
  el: HTMLElement,
  cut: PlaneCut,
  peak: number,
  o: ScaleOptions,
  t: Theme,
  ghosts: Ghost[] = [],
): void {
  const vertical = cut.plane !== 'xy';
  const color = t.cut[cut.plane];
  const norm = cut.value.map((v) => v / peak);
  const deg = cut.angle.map(rad2deg);
  const ticks = radialTicks(o);

  const ghostTraces = ghosts.map((g) => {
    const gn = g.cut.value.map((v) => v / g.peak);
    return {
      type: 'scatterpolar',
      mode: 'lines',
      r: gn.map((v) => toRadius(v, o)),
      theta: g.cut.angle.map(rad2deg),
      customdata: gn.map((v, i) => [v, hoverDb(v, o), hoverAngle(vertical, deg[i]!)]),
      hovertemplate: `${g.name}<br>${vertical ? 'θ' : 'φ'} = %{customdata[2]:.1f}°<br>|E| = %{customdata[0]:.3f}<br>%{customdata[1]:.1f} dB<extra></extra>`,
      line: { color: g.color, width: 2, dash: 'dash' },
    };
  });

  const data = [
    ...ghostTraces,
    {
      type: 'scatterpolar',
      mode: 'lines',
      r: norm.map((v) => toRadius(v, o)),
      theta: deg,
      customdata: norm.map((v, i) => [v, hoverDb(v, o), hoverAngle(vertical, deg[i]!)]),
      hovertemplate: `${vertical ? 'θ' : 'φ'} = %{customdata[2]:.1f}°<br>|E| = %{customdata[0]:.3f}<br>%{customdata[1]:.1f} dB<extra></extra>`,
      line: { color, width: 2.5 },
      fill: 'toself',
      fillcolor: color + '22',
    },
  ];

  const layout = {
    paper_bgcolor: 'rgba(0,0,0,0)',
    font: { color: t.text, family: t.font, size: 12 },
    margin: { l: 36, r: 36, t: 24, b: 24 },
    showlegend: false,
    polar: {
      bgcolor: 'rgba(0,0,0,0)',
      radialaxis: {
        range: [0, 1],
        tickvals: ticks.vals,
        ticktext: ticks.text,
        angle: vertical ? 90 : 0,
        tickangle: vertical ? 90 : 0,
        gridcolor: t.grid,
        linecolor: t.grid,
        tickfont: { size: 10, color: t.muted },
      },
      angularaxis: {
        gridcolor: t.grid,
        linecolor: t.grid,
        tickfont: { size: 11, color: t.muted },
        ...(vertical
          ? { rotation: 90, direction: 'clockwise', tickmode: 'array', tickvals: E_TICKS, ticktext: E_TEXT }
          : { rotation: 0, direction: 'counterclockwise', dtick: 30 }),
      },
    },
  };

  void Plotly.react(el, data as Plotly.Data[], layout as unknown as Partial<Plotly.Layout>, {
    displayModeBar: false,
    responsive: true,
  });
}
