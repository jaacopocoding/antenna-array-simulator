import { describe, expect, it } from 'vitest';
import { cardsCsv, cutsCsv, uvCsv } from '../src/ui/export';

describe('export CSV', () => {
  it('tagli: una riga per angolo, colonne lineari e dB per piano', () => {
    const cut = (plane: 'xz' | 'yz' | 'xy', v: number[]) => ({ plane, angle: [0, Math.PI / 2], value: v });
    const csv = cutsCsv({ xz: cut('xz', [1, 0.5]), yz: cut('yz', [0.5, 0]), xy: cut('xy', [1, 1]) }, 1).split('\n');
    expect(csv[0]).toBe('angle_deg,xz_lin,xz_dB,yz_lin,yz_dB,xy_lin,xy_dB');
    expect(csv[1]).toBe('0,1,0,0.5,-6.0206,1,0');
    // lo zero va al pavimento in dB, non a -Infinity
    expect(csv[2]).toBe('90,0.5,-6.0206,0,-100,1,0');
  });

  it('mappa u-v: solo i punti nel cerchio visibile', () => {
    const csv = uvCsv([-1, 0, 1], [0], [[null, 0.5, null]], 0.5).split('\n');
    expect(csv).toEqual(['u,v,lin,dB', '0,0,1,0']);
  });

  it('metriche: virgolette attorno ai campi con virgole', () => {
    const csv = cardsCsv([{ title: 'G', cards: [{ label: 'Fasi', value: '1°, 2°', note: '' }] }]);
    expect(csv.split('\n')[1]).toBe('G,Fasi,"1°, 2°",,,,');
  });

  it('metriche: formula, sostituzione e sorgente in colonne proprie', () => {
    const formula = { expr: 'φ = −kd cos α_max', sub: '= 0°', source: 'slide Arrays p.31' };
    const csv = cardsCsv([{ title: 'L', cards: [{ label: 'Fase', value: '0°', formula }] }]).split('\n');
    expect(csv[0]).toBe('group,quantity,value,note,formula,substitution,source');
    expect(csv[1]).toBe('L,Fase,0°,,φ = −kd cos α_max,= 0°,slide Arrays p.31');
  });
});

import { mathHtml } from '../src/ui/metrics';
describe('notazione delle formule', () => {
  it('pedici e apici', () => {
    expect(mathHtml('φ = −kd cos α_max')).toBe('φ = −kd cos α<sub>max</sub>');
    expect(mathHtml('T_{N−1}(x₀)')).toBe('T<sub>N−1</sub>(x<sub>0</sub>)');
    expect(mathHtml('20 log₁₀ x')).toBe('20 log<sub>10</sub> x');
    expect(mathHtml('R = 10^(SLL/20)')).toBe('R = 10<sup>SLL/20</sup>');
    expect(mathHtml('10^((P_t − P_min)/20) m')).toBe('10<sup>(P<sub>t</sub> − P<sub>min</sub>)/20</sup> m');
  });
});
