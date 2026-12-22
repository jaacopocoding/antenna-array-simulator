// Riquadri delle metriche: solo vista. Cosa mostrare lo decide src/ui/summary.ts.

export type Tone = '' | 'ok' | 'warn' | 'bad';

/** Formula da cui viene un valore: generale, coi numeri sostituiti, e la sorgente. */
export interface Formula {
  expr: string;
  sub?: string;
  source: string;
}

export interface Card {
  label: string;
  value: string;
  note?: string;
  tone?: Tone;
  /** Valore testuale (più piccolo dei numeri). */
  text?: boolean;
  formula?: Formula;
}

export interface CardGroup {
  title: string;
  cards: Card[];
  /** Scheda in cui sta il gruppo: id stabile e nome breve (in mancanza, il titolo). */
  id?: string;
  tab?: string;
}

/** Quali formule sono aperte: tutte (all) tranne quelle invertite a mano, o viceversa. */
export interface FormulaView {
  all: boolean;
  toggled: Set<string>;
}

export const isFormulaOpen = (v: FormulaView, label: string) => v.all !== v.toggled.has(label);

const attr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

/** x^(…) → apice, con parentesi annidate: 10^((a + b)/20) → 10<sup>(a + b)/20</sup>. */
function superscripts(s: string): string {
  let out = '';
  let i = 0;
  while (i < s.length) {
    if (s[i] === '^' && s[i + 1] === '(') {
      let depth = 0;
      let j = i + 1;
      for (; j < s.length; j++) {
        if (s[j] === '(') depth++;
        else if (s[j] === ')' && --depth === 0) break;
      }
      out += `<sup>${s.slice(i + 2, j)}</sup>`;
      i = j + 1;
    } else out += s[i++];
  }
  return out;
}

/** Notazione testuale → HTML: a_b e a_{b c} diventano pedici, x^(…) apici. */
export const mathHtml = (s: string): string =>
  superscripts(
    s
      .replace(/_\{([^}]+)\}/g, '<sub>$1</sub>')
      .replace(/_([A-Za-z0-9]+)/g, '<sub>$1</sub>')
      // Le cifre pedice Unicode in questo font sono troppo piccole: diventano <sub> vere.
      .replace(/[₀-₉]+/g, (d) => `<sub>${[...d].map((c) => c.charCodeAt(0) - 0x2080).join('')}</sub>`),
  );

function formulaBlock(c: Card): string {
  const f = c.formula!;
  return `<div class="metric-formula"><span class="f-expr">${mathHtml(f.expr)}</span>${f.sub ? `<span class="f-sub">${mathHtml(f.sub)}</span>` : ''}<span class="f-src">${mathHtml(f.source)}</span></div>`;
}

function card(c: Card, view: FormulaView): string {
  const open = c.formula && isFormulaOpen(view, c.label);
  const cls = ['metric', c.tone ? `tone-${c.tone}` : '', open ? 'show-formula' : ''].join(' ').replace(/\s+/g, ' ').trim();
  const btn = c.formula
    ? `<button type="button" class="formula-btn" data-formula="${attr(c.label)}" aria-expanded="${open ? 'true' : 'false'}" title="Show formula" aria-label="Show formula">ƒ</button>`
    : '';
  return `<div class="${cls}"><span class="metric-label">${mathHtml(c.label)}${btn}</span><span class="metric-value${c.text ? ' is-text' : ''}">${c.value}</span><span class="metric-note">${mathHtml(c.note ?? '')}</span>${c.formula ? formulaBlock(c) : ''}</div>`;
}

const groupId = (g: CardGroup) => g.id ?? g.title;

/** Scheda attiva tra quelle presenti: se manca (es. si è tolto l'array) si torna alla prima. */
export const activeGroup = (groups: CardGroup[], wanted: string): CardGroup => groups.find((g) => groupId(g) === wanted) ?? groups[0]!;

/** Una scheda per gruppo; si vede solo il gruppo attivo. */
export function renderMetrics(tabs: HTMLElement, root: HTMLElement, groups: CardGroup[], view: FormulaView, wanted: string): void {
  const active = activeGroup(groups, wanted);
  tabs.innerHTML = groups
    .map((g) => {
      const on = g === active;
      return `<button type="button" role="tab" class="tab" data-tab="${attr(groupId(g))}" aria-selected="${on}" tabindex="${on ? 0 : -1}">${mathHtml(g.tab ?? g.title)}</button>`;
    })
    .join('');
  root.innerHTML = `<h3 class="metrics-title">${mathHtml(active.title)}</h3><div class="metrics">${active.cards.map((c) => card(c, view)).join('')}</div>`;
}

/** Striscia dei numeri chiave in cima alla pagina. */
export function renderKeyFigures(root: HTMLElement, cards: Card[]): void {
  root.innerHTML = cards
    .map(
      (c) =>
        `<div class="kf${c.tone ? ` tone-${c.tone}` : ''}"><span class="kf-label">${mathHtml(c.label)}</span><span class="kf-value${c.text ? ' is-text' : ''}">${c.value}</span><span class="kf-note">${mathHtml(c.note ?? '')}</span></div>`,
    )
    .join('');
}
