// Preferenze locali (formule aperte, scheda attiva, sezioni chiuse). localStorage può mancare o
// lanciare eccezioni (modalità privata, pagine incorporate): in quel caso si va avanti senza.
export function load(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function save(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // niente da fare: la preferenza vale solo per questa visita
  }
}
