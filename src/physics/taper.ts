// Tapering: pesi di ampiezza non uniformi sugli elementi di un array lineare equispaziato.
// Si scambia un lobo principale più largo con lobi laterali più bassi.
// Fonte: le slide trattano l'array uniforme; per binomiale e Dolph-Chebyshev
// seguiamo la formulazione classica (Balanis, Antenna Theory, cap. 6.8).

/** Pesi tutti uguali a 1. */
export const uniformWeights = (N: number): number[] => Array.from({ length: N }, () => 1);

/** Normalizza al massimo, così il peso più grande vale 1. */
function normalizeMax(w: number[]): number[] {
  const m = Math.max(...w.map(Math.abs));
  return w.map((x) => x / m);
}

/**
 * Pesi binomiali: coefficienti di (1 + z)^(N−1).
 * AF ∝ |cos(ψ/2)|^(N−1): nessun lobo laterale, fascio molto largo.
 */
export function binomialWeights(N: number): number[] {
  const w = [1];
  for (let n = 1; n < N; n++) w.push((w[n - 1]! * (N - n)) / n);
  return normalizeMax(w);
}

/** Polinomio di Chebyshev T_m(x), valido anche per |x| > 1. */
function chebyshevT(m: number, x: number): number {
  if (Math.abs(x) <= 1) return Math.cos(m * Math.acos(x));
  const v = Math.cosh(m * Math.acosh(Math.abs(x)));
  return x < 0 && m % 2 === 1 ? -v : v;
}

/**
 * Pesi Dolph-Chebyshev: tutti i lobi laterali allo stesso livello −sllDb rispetto al principale,
 * con il lobo principale più stretto possibile per quel livello.
 *   AF(ψ) = T_{N−1}(x₀ cos(ψ/2)),  x₀ = cosh(acosh(R)/(N−1)),  R = 10^(SLL/20)
 * I pesi si ricavano campionando AF in ψ_k = 2πk/N e facendo la DFT inversa
 * (AF·e^{jψ(N−1)/2} è un polinomio di grado N−1 in e^{jψ}).
 */
/** x₀ = cosh(acosh(R)/(N−1)), R = 10^(SLL/20): dove T_{N−1} vale R (Balanis 6.8.3). */
export const chebyshevX0 = (N: number, sllDb: number): number => Math.cosh(Math.acosh(10 ** (sllDb / 20)) / (N - 1));

export function chebyshevWeights(N: number, sllDb: number): number[] {
  if (N <= 2) return uniformWeights(N);
  const M = N - 1;
  const x0 = chebyshevX0(N, sllDb);
  const c = (N - 1) / 2;
  const w: number[] = [];
  for (let n = 0; n < N; n++) {
    let sum = 0;
    for (let k = 0; k < N; k++) {
      const psi = (2 * Math.PI * k) / N;
      // AF è reale e pari: della DFT inversa resta solo la parte coseno.
      sum += chebyshevT(M, x0 * Math.cos(psi / 2)) * Math.cos((n - c) * psi);
    }
    w.push(sum / N);
  }
  return normalizeMax(w);
}

/**
 * Array factor con pesi, normalizzato a Σw (vale 1 a ψ = 0 se i pesi sono positivi):
 *   F(ψ) = |Σₙ wₙ e^{jnψ}| / Σₙ wₙ
 * e^{jnψ} è calcolato per ricorrenza (una sola cos/sin per valutazione).
 */
export function weightedArrayFactor(psi: number, w: readonly number[]): number {
  const c = Math.cos(psi);
  const s = Math.sin(psi);
  let re = 0;
  let im = 0;
  let cr = 1;
  let ci = 0;
  let sum = 0;
  for (const wn of w) {
    re += wn * cr;
    im += wn * ci;
    sum += wn;
    const t = cr * c - ci * s;
    ci = cr * s + ci * c;
    cr = t;
  }
  return Math.hypot(re, im) / sum;
}

/**
 * Livello del lobo laterale più alto in dB (negativo), cercato su un periodo di ψ fuori dal
 * lobo principale. null se non ci sono lobi laterali (es. binomiale).
 */
export function sidelobeLevelDb(w: readonly number[], samples = 20001): number | null {
  // Pesi reali e simmetrici → |AF| pari in ψ: basta [0, π].
  const step = Math.PI / (samples - 1);
  let prev = weightedArrayFactor(0, w);
  let k = 1;
  // Scendi fino al primo minimo locale (fine del lobo principale).
  // Tolleranza: sotto ~1e-12 è rumore numerico (es. binomiale vicino a ψ = π), non un lobo.
  for (; k < samples; k++) {
    const cur = weightedArrayFactor(k * step, w);
    if (cur > prev + 1e-12) break;
    prev = cur;
  }
  if (k >= samples) return null;
  let peak = 0;
  for (; k < samples; k++) peak = Math.max(peak, weightedArrayFactor(k * step, w));
  return peak < 1e-6 ? null : 20 * Math.log10(peak);
}

/**
 * Efficienza di taper: rapporto tra la direttività con i pesi e quella uniforme (d = λ/2),
 *   η = (Σw)² / (N Σw²)  ≤ 1.
 */
export function taperEfficiency(w: readonly number[]): number {
  const s = w.reduce((a, b) => a + b, 0);
  const s2 = w.reduce((a, b) => a + b * b, 0);
  return (s * s) / (w.length * s2);
}
