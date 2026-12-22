// Export dei dati in CSV: funzioni pure, testate in tests/export.test.ts. Il download sta in download.ts.
import type { PlaneCut, PrincipalPlane } from '../physics/parameters';
import { fieldToDb, rad2deg } from '../physics/units';
import type { CardGroup } from './metrics';

/** Numero compatto per il CSV: al massimo 6 cifre significative, senza zeri inutili. */
const num = (x: number) => String(Number(x.toPrecision(6)));

const field = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

/** I tre tagli principali, normalizzati al massimo del pattern (lineare e dB). */
export function cutsCsv(cuts: Record<PrincipalPlane, PlaneCut>, peak: number): string {
  const planes: PrincipalPlane[] = ['xz', 'yz', 'xy'];
  const rows = [['angle_deg', ...planes.flatMap((p) => [`${p}_lin`, `${p}_dB`])].join(',')];
  cuts.xz.angle.forEach((a, i) => {
    const cells = [num(rad2deg(a))];
    for (const p of planes) {
      const v = cuts[p].value[i]! / peak;
      cells.push(num(v), num(fieldToDb(v)));
    }
    rows.push(cells.join(','));
  });
  return rows.join('\n');
}

/** Mappa u-v: una riga per punto dentro il cerchio visibile. */
export function uvCsv(u: number[], v: number[], z: (number | null)[][], peak: number): string {
  const rows = ['u,v,lin,dB'];
  v.forEach((vv, i) =>
    u.forEach((uu, j) => {
      const x = z[i]![j];
      if (x === null || x === undefined) return;
      rows.push([num(uu), num(vv), num(x / peak), num(fieldToDb(x / peak))].join(','));
    }),
  );
  return rows.join('\n');
}

/** Le metriche mostrate, testo compreso (le note riportano i valori di riferimento). */
export function cardsCsv(groups: CardGroup[]): string {
  const strip = (s: string) => s.replace(/<[^>]+>/g, '');
  const rows = ['group,quantity,value,note,formula,substitution,source'];
  for (const g of groups) {
    for (const c of g.cards) {
      const f = c.formula;
      rows.push([g.title, c.label, c.value, c.note ?? '', f?.expr ?? '', f?.sub ?? '', f?.source ?? ''].map((s) => field(strip(s))).join(','));
    }
  }
  return rows.join('\n');
}
