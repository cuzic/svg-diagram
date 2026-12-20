// The checks of a deck as a whole (ADR 0095 C5): what no single figure can see, such as a slide's title against its callouts. One pure
// function the three ways of drawing a deck call once (the CLI's pptx-deck, the Worker's renderDeckPptxEdge, present), and `accept` for a
// deck (C6): the deck's rules accepted here, the figures' rules handed to each figure's spec.
import type {DeckSpec} from './deck-spec-core.ts';

/** The rules of a deck, apart from the figures' RULE_DOCS (C3): what each says, as `check --explain` shows a figure's. */
export const DECK_RULE_DOCS = {
  'deck-title-polite': 'スライドのタイトルが「です」「ます」で終わる。タイトルは常体で短く書く（表紙は除く）',
  'deck-title-label': 'スライドのタイトルが「課題：」のような短いラベルで始まる。ラベルを外し、言いたいことを文で書く',
  'deck-callout-repeats-title': '強調の行（callouts）がタイトルの言い換えになっている。意味合いか次の打ち手を書く',
} as const;
export type DeckRuleId = keyof typeof DECK_RULE_DOCS;

export interface DeckFinding {rule: DeckRuleId; severity: 'info' | 'warn'; path: string; message: string; /** Why it was accepted (C1): it is then info. */ accepted?: string}

export type Accept = Readonly<Record<string, string>>;
type AcceptingDeck = DeckSpec & {accept?: Accept};

const isDeckRule = (id: string): id is DeckRuleId => Object.hasOwn(DECK_RULE_DOCS, id);
const isCover = (s: {layout?: string}) => s.layout === 'cover';

/** D1: the titles of the slides in order, the cover left out (an untitled slide as ''): read alone, they should make the argument. */
export function deckOutline(deck: DeckSpec): string[] {
  return deck.slides.filter(s => !isCover(s)).map(s => s.title ?? '');
}

/** The text with no spaces and no punctuation, to compare a callout with its title. */
const bare = (s: string) => s.replace(/[\s\p{P}\p{S}]/gu, '');
/** A short label and a colon at the start of a title: 「課題：」, "Issue:"; not the colon of a time or a ratio (「10:30」「3:1」, as calloutOf), nor of a URL. */
const LABEL = /^([^:：]{1,10})[:：](?!\/\/)/u;
const POLITE = /(?:です|ます)[。．.！!]?$/u;

type WrittenSlide = {title?: string; question?: string; item?: string; layout?: string; section?: string};
/** Where slide i's title was written: its title, its question (ADR 0099), its agenda item (ADR 0110) or its section (a "here" slide, ADR 0098). */
function titlePath(w: WrittenSlide | undefined, i: number): string {
  if (w?.layout === 'question') return `slides[${i}].question`;
  if (w?.title === undefined && w?.item !== undefined) return `slides[${i}].item`;
  if (w?.title === undefined && w?.layout === 'here') return `slides[${i}].section`;
  return `slides[${i}].title`;
}

/**
 * What the deck as a whole says to fix (C5): about the slides' own text. `deck` is the deck as it is drawn (prepareDeck: a "here" or a
 * question slide's title filled in, an agenda item's number put first); `written`, the deck before that, says which field each title came
 * from. `accept` (the deck's, over the project's) keeps a finding but lowers it to info with the reason (C1).
 */
export function deckFindings(deck: DeckSpec, accept: Accept = {}, written: DeckSpec = deck): DeckFinding[] {
  const out: DeckFinding[] = [];
  deck.slides.forEach((s, i) => {
    const w = written.slides[i] as WrittenSlide | undefined, at = titlePath(w, i);
    // an agenda item's number (「K1 」) is the deck's, not the writer's
    const title = (w?.item !== undefined ? s.title?.replace(/^\S+\s/u, '') : s.title)?.trim();
    if (!title || isCover(s)) return;
    if (POLITE.test(title)) out.push({rule: 'deck-title-polite', severity: 'info', path: at, message: `タイトル「${title}」が「です・ます」で終わる。常体で短く書く`});
    const label = LABEL.exec(title);
    if (label && !(/[0-9０-９]$/.test(label[1] as string) && /^[0-9０-９]/.test(title.slice(label[0].length)))) {
      out.push({rule: 'deck-title-label', severity: 'info', path: at, message: `タイトルが「${label[0]}」で始まる。ラベルを外し、言いたいことを文で書く`});
    }
    const t = bare(title);
    if (t.length >= 2) (s.callouts ?? []).forEach((c, k) => {
      const b = bare(c.text);
      if (b === t || b.includes(t)) out.push({rule: 'deck-callout-repeats-title', severity: 'info', path: `slides[${i}].callouts[${k}].text`, message: `強調の行「${c.text}」がタイトルの言い換えになっている。意味合いか次の打ち手を書く`});
    });
  });
  return out.map(f => accept[f.rule] ? {...f, severity: 'info', message: `${f.message}（許容: ${accept[f.rule]}）`, accepted: accept[f.rule]} : f);
}

/** The ids of `accept` that are not the deck's: the figures' own rules, or ids the figures will report as unknown (C6). */
export function figureAccept(accept: Accept | undefined): Record<string, string> {
  return Object.fromEntries(Object.entries(accept ?? {}).filter(([id]) => !isDeckRule(id)));
}

/**
 * The deck with its `accept` handed to every figure written as a spec (C6): each figure's own `accept` wins over the deck's. A figure
 * written as a .ts path has no spec: the CLI hands it the same ids in the project's `accept` (figureAccept).
 */
export function deckAcceptFor<T>(input: T): T {
  const given = figureAccept((input as AcceptingDeck | null)?.accept);
  if (!Object.keys(given).length) return input;
  const withAccept = (f: unknown) => typeof f === 'object' && f !== null && !Array.isArray(f) ? {...f, accept: {...given, ...((f as {accept?: Accept}).accept ?? {})}} : f;
  const holders = (list: unknown) => Array.isArray(list) ? list.map(c => typeof c === 'object' && c !== null && 'figure' in c ? {...c, figure: withAccept((c as {figure: unknown}).figure)} : c) : list;
  const deck = input as unknown as AcceptingDeck;
  return {...deck, slides: deck.slides.map(s => ({...s,
    ...('figure' in s ? {figure: withAccept(s.figure)} : {}),
    ...(s.columns ? {columns: holders(s.columns)} : {}),
    ...('cells' in s ? {cells: holders((s as {cells?: unknown}).cells)} : {}),
  }))} as T;
}
