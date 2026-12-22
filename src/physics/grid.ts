// Griglie sulla sfera (θ, φ). θ ∈ [0, π] angolo polare da +z, φ ∈ [0, 2π) azimut da +x.

/** Pattern di campo lontano: |E(θ, φ)| normalizzato (massimo 1). */
export type Pattern = (theta: number, phi: number) => number;

export type Axis = 'x' | 'y' | 'z';

/**
 * cos α = r̂·û: coseno dell'angolo tra la direzione di osservazione e un asse cartesiano
 * (slide Arrays p.24-25). r̂ = (sinθ cosφ, sinθ sinφ, cosθ).
 */
export function cosAlpha(theta: number, phi: number, axis: Axis): number {
  switch (axis) {
    case 'z':
      return Math.cos(theta);
    case 'x':
      return Math.sin(theta) * Math.cos(phi);
    case 'y':
      return Math.sin(theta) * Math.sin(phi);
  }
}

/** n punti equispaziati da a a b, estremi inclusi. */
export function linspace(a: number, b: number, n: number): number[] {
  if (n < 2) return [a];
  const step = (b - a) / (n - 1);
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? b : a + i * step));
}

export interface IntegrationGrid {
  /** θ ai punti medi degli intervalli: non tocca mai i poli. */
  theta: number[];
  /** φ uniforme e periodico: 0 incluso, 2π escluso (coinciderebbe con 0). */
  phi: number[];
  dTheta: number;
  dPhi: number;
  /**
   * Peso in θ di ogni cella: ∫ sinθ dθ sulla cella, calcolato esattamente,
   * = cos(θᵢ − Δθ/2) − cos(θᵢ + Δθ/2) = 2 sinθᵢ sin(Δθ/2).
   * Σ weight · nPhi · Δφ = 4π esatto.
   */
  weight: number[];
}

/**
 * Griglia per integrare sulla sfera:
 * ∫∫ f sinθ dθ dφ ≈ Σᵢ Σⱼ f(θᵢ, φⱼ) · weightᵢ · Δφ
 * (f valutata al punto medio, sinθ integrato esattamente su ogni cella).
 */
export function integrationGrid(nTheta: number, nPhi: number): IntegrationGrid {
  const dTheta = Math.PI / nTheta;
  const dPhi = (2 * Math.PI) / nPhi;
  const theta = Array.from({ length: nTheta }, (_, i) => (i + 0.5) * dTheta);
  const halfSin = 2 * Math.sin(dTheta / 2);
  return {
    theta,
    phi: Array.from({ length: nPhi }, (_, j) => j * dPhi),
    dTheta,
    dPhi,
    weight: theta.map((t) => halfSin * Math.sin(t)),
  };
}

export interface SphereSamples {
  theta: number[];
  phi: number[];
  /** values[i][j] = pattern(theta[i], phi[j]) */
  values: number[][];
}

/** Campiona il pattern su una griglia chiusa (estremi inclusi), adatta ai grafici 3D. */
export function sampleSphere(pattern: Pattern, nTheta: number, nPhi: number): SphereSamples {
  const theta = linspace(0, Math.PI, nTheta);
  const phi = linspace(0, 2 * Math.PI, nPhi);
  const values = theta.map((t) => phi.map((p) => pattern(t, p)));
  return { theta, phi, values };
}
