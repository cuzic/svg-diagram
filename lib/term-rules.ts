import {fromSources} from './finding-rules.ts';
import {sourceOf} from './source-ref.ts';
import type {SourceRef} from './source-ref.ts';
import type {Band} from './types/index.ts';
import type {Finding} from './types/verdicts.ts';

// string fields that are text a reader sees (a connect()'s from / to and every id are not)
const TEXT_KEYS: ReadonlySet<string> = new Set(['title', 'body', 'label', 'text', 'caption', 'note', 'name', 'headline', 'sub', 'subtitle', 'tag', 'heading', 'lead', 'stamp', 'quotes', 'sourceLine', 'items', 'cells', 'rows', 'detail', 'desc', 'comment']);

export function locatedTexts(bands: readonly Band[], withHeadings = false, withCode = true): {text: string; loc?: SourceRef; heading?: true}[] {
  const out: {text: string; loc?: SourceRef; heading?: true}[] = [];
  const seen = new Set<unknown>();
  const walk = (v: unknown, text: boolean, parent?: SourceRef, field?: string, heading = false): void => {
    if (typeof v === 'string') {
      if (text && v.trim()) out.push({text: v, loc: parent, ...(heading ? {heading: true as const} : {})});
      return;
    }
    if (typeof v !== 'object' || v === null || seen.has(v)) return;
    seen.add(v);
    const loc = sourceOf(v) ?? parent;
    if (Array.isArray(v)) { for (const x of v) walk(x, text, loc, field, heading); return; }
    for (const [k, x] of Object.entries(v)) {
      // a monospaced table column or cell (a cell's own mono first, as drawn) is code (a command, an ID): not prose to read for terms
      if (!withCode && k === 'rows' && 'columns' in v && Array.isArray(v.columns) && Array.isArray(x)) {
        const cols = v.columns as {mono?: boolean}[];
        // inline code (ADR 0138) likewise: a cell or note row with spans is read for its prose pieces only
        const prose = (o: unknown, whole: unknown): unknown => typeof o === 'object' && o !== null && 'spans' in o && Array.isArray(o.spans) ? (o.spans as {text: string; code?: true}[]).filter(sp => !sp.code).map(sp => sp.text) : whole;
        for (const row of x as unknown[]) {
          const cells: unknown = Array.isArray(row) ? row : typeof row === 'object' && row !== null && 'cells' in row ? row.cells : undefined;
          if (Array.isArray(cells)) cells.forEach((c: unknown, j) => { if (!((typeof c === 'object' && c !== null && 'mono' in c ? c.mono : undefined) ?? cols[j]?.mono)) walk(prose(c, c), true, sourceOf(row as object) ?? loc, k); });
          else if (typeof row === 'object' && row !== null && 'note' in row) walk(prose(row, row.note), true, sourceOf(row) ?? loc, k);
        }
        continue;
      }
      // The full text is stored alongside its styled fragments.
      if (withHeadings && k === 'spans') continue;
      const isHeading = withHeadings && (
        k === 'title' || k === 'heading' || k === 'headline' || k === 'section' || k === 'lanes'
        || (k === 'label' && (field === 'columns' || field === 'lanes' || field === 'phases'))
        || (k === 'text' && 'role' in v && (v.role === 'title' || v.role === 'banner'))
      );
      walk(x, TEXT_KEYS.has(k) || isHeading, loc, k, isHeading);
    }
  };
  walk(bands, false);
  return out;
}

/** The strings of a diagram's bands that are meant to be read (labels, titles, bodies, table cells). */
export function textsOf(bands: readonly Band[]): string[] {
  return locatedTexts(bands).map(t => t.text);
}

const KATAKANA = /[ァ-ヴー]{3,}/g;
// words only: an id or a code with digits, - or _ (a12, aws-s3) is not a term, nor a piece of a domain, package ID or address
// (acme.example.com, AcmeCorp.acme, a@b): next to @, or to . : with more of the token on the other side
const LATIN = /(?<![A-Za-z0-9_@-]|[A-Za-z0-9_-][.:]+)[A-Za-z]{3,}(?![A-Za-z0-9_@-]|[.:]+[A-Za-z0-9_-])/g;
// a URL, a path with \ (C:\acme), a domain or package path (github.com/acme, @acme/cli, src/acme/a.ts: a / and an inner . @ :),
// and a path that starts with ~/ ./ or a / after a space or an opening bracket; a prose A/B (AWS/Azure, オンプレ/Azure) stays words
const CODE = /[A-Za-z][A-Za-z0-9+.-]*:\/\/[\w.~:/\\@%?=&#+-]*|[\w.~:/@-]*\\[\w.~:/\\@-]*|(?<![\w.~:/@-])(?=[\w.~:@-]*\/)(?=[\w.~:/@-]*[.@:]\w)[\w.~:/@-]+|(?:(?<![A-Za-z0-9_.~-])(?:~|\.{1,2})|(?<=^|[\s(（「『"'[]))\/[\w.~/@-]+/g;
const COMMAND = /(?:^|\s)--[A-Za-z]/; // a command line (a long option): its words are spelt as the tool wants
const latinWords = (t: string): string[] => COMMAND.test(t) ? [] : t.replace(CODE, ' ').match(LATIN) ?? [];
/** The words termVariants compares (katakana, then Latin), as they are spelt in `t`. */
export const termWords = (t: string): string[] => [...(t.match(KATAKANA) ?? []), ...latinWords(t)];
// all-lowercase and Capitalised are the same class (a word at the start of a sentence); ALLCAPS and camelCase are different classes
const caseClass = (w: string): string => w === w.toUpperCase() ? 'upper' : w === w.toLowerCase() || w === (w[0] ?? '').toUpperCase() + w.slice(1).toLowerCase() ? 'plain' : 'mixed';

/** Spellings of one term that differ only by a trailing long vowel mark or by letter case class, inside one diagram. */
export function termVariants(texts: readonly string[]): string[][] {
  const kana = new Map<string, Set<string>>(), latin = new Map<string, Map<string, string>>();
  for (const t of texts) {
    for (const m of t.matchAll(KATAKANA)) { const k = m[0].replace(/ー+$/, ''); if (k.length >= 3) kana.set(k, (kana.get(k) ?? new Set()).add(m[0])); }
    for (const w of latinWords(t)) { const k = w.toLowerCase(); const byClass = latin.get(k) ?? new Map<string, string>(); if (!byClass.has(caseClass(w))) byClass.set(caseClass(w), w); latin.set(k, byClass); }
  }
  return [...[...kana.values()].filter(s => s.size > 1).map(s => [...s].sort()), ...[...latin.values()].filter(m => m.size > 1).map(m => [...m.values()].sort())];
}

/** `terms`: {"ユーザー": ["利用者", "ユーザ"]} — the preferred word and the spellings that should not appear. */
export function termFindings(bands: readonly Band[], terms: Readonly<Record<string, readonly string[]>> | undefined): Finding[] {
  const texts = locatedTexts(bands, false, false), out: Finding[] = [];
  const variants = termVariants(texts.map(t => t.text)).filter(v => !terms || !Object.entries(terms).some(([p, avoid]) => v.every(w => w === p || avoid.includes(w)))); // the glossary says it better
  const wordRefs = new Map<string, Set<SourceRef>>();
  if (variants.length) for (const {text, loc} of texts) {
    if (!loc) continue;
    for (const word of termWords(text)) {
      const refs = wordRefs.get(word) ?? new Set();
      refs.add(loc);
      wordRefs.set(word, refs);
    }
  }
  for (const v of variants) out.push({...fromSources(v.flatMap(word => [...(wordRefs.get(word) ?? [])])), rule: 'term-variant', severity: 'warn', message: `同じ語の表記が揺れている: ${v.map(w => `「${w}」`).join(' と ')}。どちらかに揃える（揃える語を .svg-diagram.json の "terms" に書くと、全ての図で見張る）`});
  for (const [prefer, avoid] of Object.entries(terms ?? {})) {
    const refs = new Set<SourceRef | undefined>();
    const hit = avoid.filter(a => {
      if (!a) return false;
      const matches = texts.filter(t => t.text.toLowerCase().includes(a.toLowerCase()));
      for (const {loc} of matches) refs.add(loc);
      return matches.length > 0;
    });
    if (hit.length) out.push({...fromSources(refs), rule: 'term-avoid', severity: 'warn', message: `${hit.map(a => `「${a}」`).join('、')} は用語集で「${prefer}」に統一する語`});
  }
  return out;
}
