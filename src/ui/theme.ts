// Colori dei grafici letti dalle variabili CSS, così seguono il tema chiaro/scuro.
import type { PrincipalPlane } from '../physics/parameters';

export interface Theme {
  text: string;
  /** Sfondo dei pannelli (per i PNG esportati). */
  panel: string;
  font: string;
  muted: string;
  grid: string;
  cut: Record<PrincipalPlane, string>;
  accent: string;
  danger: string;
  elements: string;
  surface: [number, string][];
}

const cssVar = (name: string): string =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim();

export function readTheme(): Theme {
  return {
    text: cssVar('--text'),
    panel: cssVar('--panel'),
    font: getComputedStyle(document.body).fontFamily,
    muted: cssVar('--muted'),
    grid: cssVar('--grid'),
    cut: { xz: cssVar('--cut-xz'), yz: cssVar('--cut-yz'), xy: cssVar('--cut-xy') },
    accent: cssVar('--accent'),
    danger: cssVar('--danger'),
    elements: cssVar('--elements'),
    surface: [
      [0, cssVar('--surf-0')],
      [0.5, cssVar('--surf-1')],
      [1, cssVar('--surf-2')],
    ],
  };
}

export function onThemeChange(cb: () => void): void {
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', cb);
}
