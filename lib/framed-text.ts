// ADR 0120 D3: framed text (the inventory's `framed-text` items, D5) measured again as it is drawn, line by line, and held against
// its frame. Text whose box reaches a ruled side's ink is a problem (text-crosses-rule); text within 2px of it is a warn (text-near-rule).
import type {FontFamily, Measured, MeasureRequest} from './types/core.ts';
import type {Finding} from './types/verdicts.ts';
import type {InventoryItem} from './types/inventory.ts';

/** D3: closer than this to a rule's ink is text-near-rule. */
export const NEAR_RULE_PX = 2;
/** The bundled font's ascent and descent as ratios of the size (lib/font-box.ts), for a measurer that does not return them. */
const ASCENT = 0.88, DESCENT = 0.24;

type Framed = Extract<InventoryItem, {kind: 'framed-text'}>;
export type MeasureOf = (text: string, size: number, weight: number, font: FontFamily) => Measured | undefined;

/** Every piece of every framed line, to measure. */
export function framedTextRequests(items: readonly InventoryItem[]): Required<MeasureRequest>[] {
  return framed(items).flatMap(it => it.lines.flatMap(l => l.runs.map(r => ({text: r.text, size: l.size, weight: r.weight, font: r.font}))));
}

const framed = (items: readonly InventoryItem[]): Framed[] => items.filter((i): i is Framed => i.kind === 'framed-text');

/** The verdict on each framed item: the side its text goes furthest past or nearest to, once per item. */
export function framedTextFindings(items: readonly InventoryItem[], measure: MeasureOf): {problems: {owner: string; message: string}[]; warns: (Finding & {owner: string})[]} {
  const problems: {owner: string; message: string}[] = [], warns: (Finding & {owner: string})[] = [];
  for (const it of framed(items)) {
    let worst: {side: string; gap: number; text: string} | undefined;
    for (const l of it.lines) {
      const ms = l.runs.map(r => measure(r.text, l.size, r.weight, r.font));
      if (ms.some(m => m === undefined)) continue; // (not measured: nothing to judge)
      const w = ms.reduce((s, m) => s + (m as Measured).w, 0);
      const ascent = Math.max(...ms.map(m => (m as Measured).ascent ?? ASCENT * l.size)), descent = Math.max(...ms.map(m => (m as Measured).descent ?? DESCENT * l.size));
      const left = l.anchor === 'middle' ? l.x - w / 2 : l.anchor === 'end' ? l.x - w : l.x, right = left + w;
      const text = l.runs.map(r => r.text).join('');
      const gaps: [string, boolean, number][] = [
        ['左', it.ruled.left, left - it.frame.x], ['右', it.ruled.right, it.frame.x + it.frame.w - right],
        ['上', it.ruled.top, l.y - ascent - it.frame.y], ['下', it.ruled.bottom, it.frame.y + it.frame.h - (l.y + descent)],
      ];
      for (const [side, ruled, gap] of gaps) if (ruled && (!worst || gap < worst.gap)) worst = {side, gap, text};
    }
    if (!worst || worst.gap >= NEAR_RULE_PX) continue;
    const px = Math.round(Math.abs(worst.gap) * 10) / 10;
    if (worst.gap < 0) problems.push({owner: it.owner, message: `[text-crosses-rule] ${it.owner}: 「${worst.text}」が${worst.side}の線を ${px}px 越える`});
    else warns.push({owner: it.owner, rule: 'text-near-rule', severity: 'warn', message: `${it.owner}: 「${worst.text}」が${worst.side}の線まで ${px}px`, data: {band: it.owner, measured: px, threshold: NEAR_RULE_PX}});
  }
  return {problems, warns};
}
