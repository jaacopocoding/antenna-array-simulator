// Conversioni di unità. Nel codice gli angoli sono sempre in radianti:
// i gradi compaiono solo nella UI.

export const deg2rad = (deg: number): number => (deg * Math.PI) / 180;
export const rad2deg = (rad: number): number => (rad * 180) / Math.PI;

/** Grandezze di potenza (direttività, guadagno): 10·log10(x). */
export const powerToDb = (x: number): number => 10 * Math.log10(x);

/**
 * Grandezze di campo (|E| normalizzato): 20·log10(x).
 * Sotto `floorDb` il risultato viene bloccato al pavimento (evita -Infinity sugli zeri).
 */
export function fieldToDb(x: number, floorDb = -100): number {
  if (x <= 0) return floorDb;
  return Math.max(20 * Math.log10(x), floorDb);
}
