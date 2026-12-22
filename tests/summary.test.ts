import { describe, expect, it } from 'vitest';
import { chebyshevWeights } from '../src/physics/taper';
import { arrayPattern, psiHalfPower, steeringPhase } from '../src/physics/arrayFactor';
import { ELEMENTS, isotropic, orientElement } from '../src/physics/elements';
import { deg2rad } from '../src/physics/units';
import { computeAntenna, computeLinear, computeLink, computePlanar } from '../src/ui/model';
import { antennaCards, compareCards, fmtArea, fmtLength, linearCards, linkCards, planarCards } from '../src/ui/summary';
import { DEFAULT_STATE } from '../src/ui/presets';
import type { AppState } from '../src/ui/controls/controls';
import type { Card } from '../src/ui/metrics';

const UNIFORM = { kind: 'uniform', sllDb: 30 } as const;
const linear = (N: number, d: number, alphaDeg: number, w?: number[]) =>
  computeLinear({ N, dOverLambda: d, axis: 'z', phase: steeringPhase(d, deg2rad(alphaDeg)), ...(w ? { weights: w } : {}) }, alphaDeg, 'draft');
const find = (cards: Card[], label: string) => {
  const c = cards.find((x) => x.label.startsWith(label));
  if (!c?.formula) throw new Error(`nessuna formula per "${label}"`);
  return c.formula;
};

describe('formule accanto alle metriche', () => {
  it('ogni card ha formula e sorgente', () => {
    const s: AppState = structuredClone(DEFAULT_STATE);
    const ant = computeAntenna(isotropic, 'draft');
    const p = { M: 4, N: 4, dx: 0.5, dy: 0.5, theta0: deg2rad(30), phi0: 0 };
    const all = [
      ...antennaCards(ant, 'isotropic', 'z', true),
      ...linearCards(linear(5, 0.5, 90), UNIFORM).cards,
      ...planarCards(computePlanar(p, isotropic, 'draft'), UNIFORM).cards,
      ...linkCards(computeLink(ant, isotropic, s), s).cards,
      ...compareCards(ant, ant, 'A').cards,
    ];
    for (const c of all) {
      expect(c.formula?.expr, c.label).toBeTruthy();
      expect(c.formula?.source, c.label).toBeTruthy();
    }
  });

  it('broadside N = 5, d = 0.8λ: D ≈ 2N·d/λ = 8 (p.39) e β_FN = asin(λ/(N d)) (p.36)', () => {
    const cards = linearCards(linear(5, 0.8, 90), UNIFORM).cards;
    const D = find(cards, 'Array factor directivity');
    expect(D.source).toContain('p. 38');
    expect(D.sub).toContain('2·5·0.80 = 8.00');
    expect(find(cards, 'FNBW').sub).toContain('asin(1/(5·0.80))');
  });

  it('fase di puntamento: d = λ/2, α_max = 60° → φ = −90° (p.31)', () => {
    const f = find(linearCards(linear(5, 0.5, 60), UNIFORM).cards, 'Progressive phase');
    expect(f.expr).toBe('φ = −kd cos α_max');
    expect(f.sub).toContain('= −90.0°');
  });

  it('limite grating lobe broadside N = 5: (1 − 1/5)/(1 + 0) = 0.800 (p.45-47)', () => {
    expect(find(linearCards(linear(5, 0.5, 90), UNIFORM).cards, 'Grating').sub).toContain('= 0.800');
  });

  it('HPBW uniforme: riporta ψ_HP', () => {
    const f = find(linearCards(linear(8, 0.5, 90), UNIFORM).cards, 'HPBW');
    expect(f.sub).toContain(`ψ_HP = ${psiHalfPower(8).toFixed(3)}`);
  });

  it('Chebyshev N = 5, 20 dB: R = 10, x₀ = 1.293 (Balanis es. 6.9)', () => {
    const l = linear(5, 0.5, 90, chebyshevWeights(5, 20));
    const cards = linearCards(l, { kind: 'chebyshev', sllDb: 20 }).cards;
    const sll = find(cards, 'Sidelobe level');
    expect(sll.sub).toContain('R = 10^(20/20) = 10.00');
    expect(sll.sub).toMatch(/x₀ = .* = 1\.293$/);
    expect(find(cards, 'Taper efficiency').sub).toContain(`= ${l.eta.toFixed(3)}`);
  });

  it('hertziano isolato: ⟨sin²θ⟩ = 2/3 e HPBW = 90° da sin θ = 1/√2', () => {
    const ant = computeAntenna(orientElement(ELEMENTS.hertzian.pattern, 'z'), 'draft');
    const cards = antennaCards(ant, 'hertzian', 'z', true);
    expect(find(cards, 'Directivity').sub).toContain('2/3');
    expect(find(cards, 'HPBW, xz plane').sub).toContain('45°');
  });

  it('planare puntato a θ₀ = 30°, φ₀ = 0, d = λ/2: u₀ = 0.5, β_x = −90°', () => {
    const p = { M: 4, N: 4, dx: 0.5, dy: 0.5, theta0: deg2rad(30), phi0: 0 };
    const cards = planarCards(computePlanar(p, isotropic, 'draft'), UNIFORM).cards;
    expect(find(cards, 'Steering direction').sub).toContain('= 0.500');
    expect(find(cards, 'Phases').sub).toContain('= −90.0°');
  });

  it('collegamento a 2.4 GHz, 1 km: L = 100.05 dB', () => {
    const s: AppState = structuredClone(DEFAULT_STATE);
    s.mode = 'none';
    s.element = 'halfWave';
    const pattern = orientElement(ELEMENTS.halfWave.pattern, 'z');
    const ant = computeAntenna(pattern, 'draft');
    const cards = linkCards(computeLink(ant, pattern, s), s).cards;
    expect(find(cards, 'Free-space path loss').sub).toContain('100.05 dB');
    expect(find(cards, 'Radiation resistance').expr).toContain('4π η₀ C²/D');
    expect(find(cards, 'Received power').expr).toContain('G_t G_r');
  });
});

describe('collegamento: direzione del ricevitore e polarizzazione', () => {
  const run = (mut: (s: AppState) => void, element: 'hertzian' | 'halfWave' = 'halfWave') => {
    const s: AppState = structuredClone(DEFAULT_STATE);
    s.mode = 'none';
    s.element = element;
    s.link = { ...s.link, aim: 'manual', thetaRDeg: 90, phiRDeg: 0, rx: 'halfWave', rxThetaDeg: 0, rxPhiDeg: 0 };
    mut(s);
    const pattern = orientElement(ELEMENTS[element].pattern, 'z');
    const ant = computeAntenna(pattern, 'draft');
    return linkCards(computeLink(ant, pattern, s), s).cards;
  };
  const card = (cards: Card[], label: string) => cards.find((c) => c.label.startsWith(label))!;

  it('dipoli λ/2 paralleli a 2.4 GHz, 1 km: PLF = 1, P_r ≈ −75.8 dBm', () => {
    const cards = run(() => {});
    expect(card(cards, 'Polarization loss factor').value).toBe('1.000');
    expect(card(cards, 'Received power').value).toBe('−75.8 dBm');
  });

  it('ricevitore ruotato di 45° nel piano yz: PLF = 1/2, P_r ≈ −78.8 dBm', () => {
    const cards = run((s) => {
      s.link.rxThetaDeg = 45;
      s.link.rxPhiDeg = 90;
    });
    expect(card(cards, 'Polarization loss factor').value).toBe('0.500');
    expect(card(cards, 'Polarization loss factor').formula!.sub).toContain('cos ψ_p = 0.707');
    expect(card(cards, 'Received power').value).toBe('−78.8 dBm');
    // G_r resta massimo: l'asse è ancora perpendicolare alla congiungente
    expect(card(cards, 'G_r').value).toBe('2.15 dBi');
  });

  it('dipoli incrociati: nessun segnale', () => {
    const cards = run((s) => {
      s.link.rxThetaDeg = 90;
      s.link.rxPhiDeg = 90;
    });
    expect(card(cards, 'Polarization loss factor').value).toBe('0.000');
    expect(card(cards, 'Received power').value).toBe('none');
  });

  it('hertziano verso θ = 45°: G_t = 1.5·sin²45° = 0.75, −3.01 dB dal massimo', () => {
    const cards = run((s) => (s.link.thetaRDeg = 45), 'hertzian');
    const gt = card(cards, 'G_t');
    expect(gt.value).toBe('−1.25 dBi');
    expect(gt.note).toContain('−3.01 dB');
    expect(gt.formula!.sub).toContain('= 0.750');
  });

  it('portata massima con P_min = −90 dBm: 5.16 km, margine a 1 km +14.2 dB', () => {
    const cards = run((s) => (s.link.PminDbm = -90));
    const c = card(cards, 'Maximum range');
    expect(c.value).toBe('5.16 km');
    expect(c.note).toContain('+14.2 dB');
    expect(c.formula!.sub).toContain('−(−90.0)');
  });

  it('incrociati: portata nulla', () => {
    const cards = run((s) => {
      s.link.rxThetaDeg = 90;
      s.link.rxPhiDeg = 90;
    });
    expect(card(cards, 'Maximum range').value).toBe('none');
  });

  it('G_r fisso: polarizzazione non definita, supposta adattata', () => {
    const cards = run((s) => (s.link.rx = 'custom'));
    expect(card(cards, 'Polarization loss factor').value).toBe('1 (assumed)');
  });
});

import { keyFigures } from '../src/ui/summary';
describe('numeri chiave in cima alla pagina', () => {
  const s0: AppState = structuredClone(DEFAULT_STATE);
  it('dipolo λ/2 isolato: D in dBi, HPBW del piano E, massimo, P_r', () => {
    const s: AppState = { ...s0, mode: 'none', element: 'halfWave' };
    const pattern = orientElement(ELEMENTS.halfWave.pattern, 'z');
    const ant = computeAntenna(pattern, 'draft');
    const k = keyFigures(ant, null, null, computeLink(ant, pattern, s), s);
    expect(k.map((c) => c.label)).toEqual(['Directivity', 'HPBW, xz plane (E)', 'Direction of maximum', 'Received power']);
    expect(k[0]!.value).toBe('2.15 dBi');
    expect(k[0]!.note).toBe('D = 1.64');
    expect(k[1]!.value).toMatch(/^7[89]\.\d°$/);
  });

  it('broadside N = 5, d = λ: il quarto numero sono i grating lobe, in rosso', () => {
    const s: AppState = structuredClone(s0);
    const lin = linear(5, 1, 90);
    const pattern = arrayPattern(isotropic, lin.arr);
    const ant = computeAntenna(pattern, 'draft');
    const k = keyFigures(ant, lin, null, computeLink(ant, pattern, s), s);
    expect(k[3]!.label).toBe('Grating lobes');
    expect(k[3]!.tone).toBe('bad');
  });
});

describe('formato dei numeri', () => {
  it('mai notazione esponenziale per lunghezze e aree', () => {
    expect(fmtArea(0.108)).toBe('1080 cm²');
    expect(fmtArea(2500)).toBe('2500 m²');
    expect(fmtLength(999.9)).toBe('1000 m');
    expect(fmtLength(5160)).toBe('5.16 km');
    expect(fmtLength(2.5e6)).toBe('2500 km');
    expect(fmtLength(1000)).toBe('1.00 km');
  });

  it('valori negativi col segno meno, non col trattino', () => {
    const p = { M: 8, N: 8, dx: 0.5, dy: 0.5, theta0: deg2rad(30), phi0: deg2rad(45) };
    const pl = planarCards(computePlanar(p, isotropic, 'draft'), UNIFORM).cards;
    const li = linearCards(linear(5, 0.5, 60), UNIFORM).cards;
    expect(pl.find((c) => c.label.startsWith('Phases'))!.value).toBe('−63.6°, −63.6°');
    expect(li.find((c) => c.label.startsWith('Progressive'))!.value).toBe('−90.0°');
    for (const c of [...pl, ...li]) expect(`${c.value} ${c.note ?? ''}`, c.label).not.toMatch(/(^|[^\w])-\d/);
  });
});
