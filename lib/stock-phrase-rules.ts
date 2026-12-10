import {cloneData} from './clone-data.ts';
import {fromSources} from './finding-rules.ts';
import type {SourceRef} from './source-ref.ts';
import {STOCK_PHRASES} from './stock-phrases.ts';
import {locatedTexts} from './term-rules.ts';
import type {LegendItem} from './types/containers.ts';
import type {Band, DiagramData} from './types/index.ts';
import type {Finding} from './types/verdicts.ts';

type StockPhrase = typeof STOCK_PHRASES[number];

const JAPANESE = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u;
const LATIN = /\p{Script=Latin}/u;
const NON_LATIN_LETTER = /(?!\p{Script=Latin})\p{L}/u;
const ENGLISH_WORD = '[\\p{Script=Latin}\\p{Nd}]';
const HAN = '\\p{Script=Han}';
const ALIASES: Readonly<Record<string, string>> = {
  '幾つか': '(?:幾|いく)つか',
  'unlock value': 'unlock(?:s|ing)? value',
  "in today's rapidly evolving landscape": "in today['’]s rapidly evolving landscape",
  'one-stop shop': 'one[- ]stop[- ]shop',
  empower: 'empower(?:s|ed|ing)?',
  utilize: 'utili[sz](?:e[sd]?|ing)',
  'ring-fence': 'ring[- ]fenc(?:ed?|ing)',
  liaise: 'liais(?:es?|ing)',
};

function stockMatchers(): Record<StockPhrase['lang'], {entry: StockPhrase; pattern: RegExp}[]> {
  const matchers: Record<StockPhrase['lang'], {entry: StockPhrase; pattern: RegExp}[]> = {ja: [], en: []};
  for (const entry of STOCK_PHRASES) {
    const {phrase, lang} = entry;
    const text = ALIASES[phrase] ?? phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = lang === 'en'
      ? new RegExp(`(?<!${ENGLISH_WORD})${text}(?!${ENGLISH_WORD})`, 'iu')
      : new RegExp(`${text}${/\p{Script=Han}$/u.test(phrase) ? `(?!${HAN})` : ''}`, 'u');
    matchers[lang].push({entry, pattern});
  }
  return matchers;
}

// The automatic legend gives each item the notation key used to select its wording (see listedNotation).
const LEGEND_FIELDS = [
  ['role', 'role'], ['edge', 'edge'], ['mark', 'mark'], ['ftaEvent', 'fta-event'], ['ftaGate', 'fta-gate'],
  ['tone', 'tone'], ['weight', 'weight'],
] as const;

/** Mark the default wording on generated legend items after the renderer has copied the bands. */
export function markDefaultLegendLabels(items: readonly LegendItem[], hasWrittenLabel: (key: string) => boolean): void {
  for (const item of items) {
    const field = LEGEND_FIELDS.find(([name]) => item[name]);
    const key = field ? `${field[1]}:${item[field[0]]}` : item.arrow === 'both' ? 'arrow:both' : `line:${item.line ?? 'solid'}`;
    if (!hasWrittenLabel(key)) Object.defineProperty(item, 'templateText', {value: 'label'});
  }
}

/** Project marked fields out of the data passed to the shared text walker. */
function withoutTemplateText(bands: readonly Band[]): readonly Band[] {
  const seen = new Set<object>();
  const replacements = new WeakMap<object, unknown>();
  let marked = false;
  function visit(value: unknown): void {
    if (value === null || typeof value !== 'object' || seen.has(value)) return;
    seen.add(value);
    const field = 'templateText' in value ? value.templateText : undefined;
    if (field === 'title' || field === 'label') {
      const {[field]: _generated, ...rest} = value as {title?: string; label?: string};
      replacements.set(value, rest);
      marked = true;
    }
    for (const child of Object.values(value)) visit(child);
  }
  visit(bands);
  return marked ? cloneData(bands, replacements) : bands;
}

function inferLanguage(text: string): StockPhrase['lang'] | undefined {
  if (JAPANESE.test(text)) return 'ja';
  return LATIN.test(text) && !NON_LATIN_LETTER.test(text) ? 'en' : undefined;
}

export function stockPhraseFindings(bands: readonly Band[], lang?: DiagramData['lang']): Finding[] {
  const texts = locatedTexts(withoutTemplateText(bands));
  if (!texts.length) return [];
  const matchers = stockMatchers();
  const matches = new Map<StockPhrase, (SourceRef | undefined)[]>();
  for (const {text, loc} of texts) {
    const language = lang ?? inferLanguage(text);
    if (!language) continue;
    const normalized = text.replace(/\s+/g, language === 'ja' ? '' : ' ');
    for (const {entry, pattern} of matchers[language]) {
      if (!pattern.test(normalized)) continue;
      const refs = matches.get(entry);
      if (refs) refs.push(loc);
      else matches.set(entry, [loc]);
    }
  }
  return [...matches].map(([{phrase, instead}, refs]) => ({
    ...fromSources(refs), rule: 'text-stock-phrase', severity: 'info',
    message: `決まり文句「${phrase}」: ${instead}(利用者が指定した文言なら変えない)`,
  }));
}
