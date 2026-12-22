import { describe, expect, it } from 'vitest';
import { integrationGrid, linspace, sampleSphere } from '../src/physics/grid';

describe('linspace', () => {
  it('include gli estremi', () => {
    const v = linspace(0, Math.PI, 5);
    expect(v).toHaveLength(5);
    expect(v[0]).toBe(0);
    expect(v[4]).toBe(Math.PI);
    expect(v[2]).toBeCloseTo(Math.PI / 2, 12);
  });
});

describe('integrationGrid', () => {
  it('ha i pesi giusti: ∫ dΩ = 4π', () => {
    const g = integrationGrid(180, 360);
    let sum = 0;
    for (const w of g.weight) sum += w * g.dPhi * g.phi.length;
    expect(sum).toBeCloseTo(4 * Math.PI, 10);
  });

  it('θ a punto medio, φ periodico senza duplicare 2π', () => {
    const g = integrationGrid(4, 8);
    expect(g.theta[0]).toBeCloseTo(Math.PI / 8, 12);
    expect(g.phi[0]).toBe(0);
    expect(g.phi[7]).toBeCloseTo((7 * 2 * Math.PI) / 8, 12);
  });
});

describe('sampleSphere', () => {
  it('campiona il pattern su griglia chiusa (θ e φ inclusi gli estremi)', () => {
    const s = sampleSphere((t) => Math.sin(t), 3, 5);
    expect(s.theta).toHaveLength(3);
    expect(s.phi).toHaveLength(5);
    expect(s.values).toHaveLength(3);
    expect(s.values[1]).toHaveLength(5);
    expect(s.values[1]![0]).toBeCloseTo(1, 12);
    expect(s.values[0]![0]).toBeCloseTo(0, 12);
  });
});
