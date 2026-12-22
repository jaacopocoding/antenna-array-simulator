// Parametri d'antenna oltre il diagramma: guadagno, area equivalente, resistenza di radiazione,
// collegamento in spazio libero (Friis) e distanza di campo lontano.
// Formule standard dei parametri d'antenna (Balanis, Antenna Theory, cap. 2 e 4).
import { powerToDb } from './units';

/** Velocità della luce nel vuoto [m/s]. */
export const C0 = 299_792_458;
/** Impedenza del vuoto η₀ = μ₀c [Ω] (≈ 120π). */
export const ETA0 = 376.730313668;

/** λ = c/f [m]. */
export const wavelength = (f: number): number => C0 / f;

export const dbmToWatt = (dbm: number): number => 10 ** ((dbm - 30) / 10);
export const wattToDbm = (w: number): number => powerToDb(w) + 30;

/** Guadagno G = η_rad · D (Balanis 2.9): η_rad tiene conto delle perdite ohmiche. */
export const gain = (etaRad: number, D: number): number => etaRad * D;

/** Area equivalente A_eq = λ² G / (4π) (Balanis 2.15, con adattamento e polarizzazione ideali). */
export const effectiveArea = (G: number, lambda: number): number => (lambda * lambda * G) / (4 * Math.PI);

/**
 * Costante di campo C di un elemento: r|E| = η₀ |I| C · F(θ,φ), con max F = 1.
 * Da qui U_max = η₀|I|²C²/2 e, con P_rad = |I|² R_rad / 2 e D = 4π U_max / P_rad:
 *   R_rad = 4π η₀ C² / D
 */
export const radiationResistance = (C: number, D: number, eta0 = ETA0): number => (4 * Math.PI * eta0 * C * C) / D;

/** Hertziano: r|E| = η₀ I k L sinθ / (4π) → C = kL/(4π) = (L/λ)/2 (Balanis 4.2). */
export const hertzianFieldConstant = (LOverLambda: number): number => LOverLambda / 2;

/** Dipolo λ/2: r|E| = η₀ I cos(π/2 cosθ) / (2π sinθ) → C = 1/(2π) (Balanis 4.6). */
export const HALF_WAVE_FIELD_CONSTANT = 1 / (2 * Math.PI);

/** Forma chiusa del hertziano: R_rad = 80π² (L/λ)² (con η₀ = 120π). */
export const hertzianRadiationResistance = (LOverLambda: number): number =>
  80 * Math.PI * Math.PI * LOverLambda * LOverLambda;

/** Attenuazione di spazio libero L_fs = (4πR/λ)², in dB. */
export const freeSpaceLossDb = (lambda: number, R: number): number => 20 * Math.log10((4 * Math.PI * R) / lambda);

/**
 * Formula di Friis (Balanis 2.17), antenne adattate e co-polarizzate, in campo lontano:
 *   P_r / P_t = G_t G_r (λ / 4πR)²   →   P_r[dBm] = P_t[dBm] + G_t[dBi] + G_r[dBi] − L_fs[dB]
 */
export const friisReceivedDbm = (PtDbm: number, GtDbi: number, GrDbi: number, lambda: number, R: number): number =>
  PtDbm + GtDbi + GrDbi - freeSpaceLossDb(lambda, R);

/** Distanza di Fraunhofer 2D²/λ, con D la dimensione massima dell'antenna. */
export const fraunhoferDistance = (size: number, lambda: number): number => (2 * size * size) / lambda;
