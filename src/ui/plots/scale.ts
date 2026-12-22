import { fieldToDb } from '../../physics/units';

export type Scale = 'linear' | 'db';

export interface ScaleOptions {
  scale: Scale;
  /** Dinamica mostrata in scala dB: da 0 a −rangeDb. */
  rangeDb: number;
}

/** Mappa |E| normalizzato (0..1) sul raggio del grafico (0..1). */
export function toRadius(v: number, o: ScaleOptions): number {
  if (o.scale === 'linear') return v;
  return (fieldToDb(v, -o.rangeDb) + o.rangeDb) / o.rangeDb;
}

/** Valore in dB da mostrare nell'hover (pavimento a −rangeDb). */
export const hoverDb = (v: number, o: ScaleOptions): number => fieldToDb(v, -Math.max(o.rangeDb, 60));

export function radialTicks(o: ScaleOptions): { vals: number[]; text: string[] } {
  if (o.scale === 'linear') {
    const vals = [0.25, 0.5, 0.75, 1];
    return { vals, text: vals.map((v) => v.toString()) };
  }
  const step = o.rangeDb <= 20 ? 5 : 10;
  const dbs: number[] = [];
  for (let d = -o.rangeDb; d <= 0; d += step) dbs.push(d);
  return {
    vals: dbs.map((d) => (d + o.rangeDb) / o.rangeDb),
    text: dbs.map((d) => (d === 0 ? '0 dB' : `−${Math.abs(d)}`)),
  };
}
