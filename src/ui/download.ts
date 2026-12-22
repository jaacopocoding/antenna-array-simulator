// Download di file e immagini dal browser (DOM e Plotly: non testabile in Node).
import Plotly from 'plotly.js-dist-min';

export function downloadText(filename: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** PNG di un grafico Plotly, con lo sfondo del pannello (a schermo lo sfondo è trasparente). */
export async function downloadPlotPng(el: HTMLElement, filename: string, background: string): Promise<void> {
  await Plotly.relayout(el, { paper_bgcolor: background } as Partial<Plotly.Layout>);
  try {
    await Plotly.downloadImage(el, { format: 'png', filename, width: el.clientWidth * 2 || 1200, height: el.clientHeight * 2 || 900 });
  } finally {
    await Plotly.relayout(el, { paper_bgcolor: 'rgba(0,0,0,0)' } as Partial<Plotly.Layout>);
  }
}
