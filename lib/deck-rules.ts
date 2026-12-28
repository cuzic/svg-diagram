// The checks of a deck as a whole (ADR 0095 C5): what no single figure can see, such as a slide's title against its callouts. One pure
// function the three ways of drawing a deck call once (the CLI's pptx-deck, the Worker's renderDeckPptxEdge, present), and `accept` for a
// deck (C6): the deck's rules accepted here, the figures' rules handed to each figure's spec.
import {FIGURE_ACCEPT_MAX} from './spec-kit.ts';
import type {DeckSpec} from './deck-spec-core.ts';
import {termVariants, termWords} from './term-rules.ts';
import {bare as unbulleted, isEmphasis, kindOf, type ListItem} from './deck-lists.ts';
import {slidePaths} from './deck-sections.ts';

/** The rules of a deck, apart from the figures' RULE_DOCS (C3): what each says, as `check --explain` shows a figure's. */
export const DECK_RULE_DOCS = {
  'deck-title-polite': 'スライドのタイトルが「です」「ます」で終わる。タイトルは常体で短く書く（表紙は除く）',
  'deck-title-label': 'スライドのタイトルが「課題：」のような短いラベルで始まる。ラベルを外し、言いたいことを文で書く',
  'deck-callout-repeats-title': '強調の行（callouts）がタイトルの言い換えになっている。意味合いか次の打ち手を書く',
  'deck-same-form': '本文のスライドの 6 割以上が同じ見せ方（図の部品の並び）。別の論点が同じに見える。比べるための繰り返しなら accept で理由を書く',
  'deck-title-count': 'タイトルが「3 つのポイント」のように中身の個数を先に示す。中身を数に合わせたくなるので、結論を書き、数は中身から決める',
  'deck-title-count-mismatch': 'タイトルの個数（「3 つの施策」）と、図（steps・chevron・pyramid）の項目の数が違う',
  'deck-chart-no-message': 'チャートのスライドに、言いたいこと（結論の文のタイトル、lead、callouts、文の段）が無い',
  'deck-term-variant': '同じ語の表記が、スライドをまたいで揺れている（ユーザ / ユーザー など）。デッキ全体で 1 つに揃える',
  'text-two-sentences': 'デッキの図の 1 つの箱か、一覧の 1 つの項目に 2 文以上ある。1 つの箱・項目には 1 文（要点）を置き、説明はノートか別の箱へ',
  'deck-list-many': '段の一覧（list）の項目が 7 つ以上ある。6 項目までに絞るか、2 枚に分ける',
  'deck-list-long': '一覧の項目の文字が長い（見出し 16 字、説明・行 50 字、入れ子の行 30 字を超える）。短くし、残りはノートへ',
  'deck-list-emphasis-many': '1 枚のスライドに一覧の強調（emphasis）が 2 つ以上ある。いちばん言いたい 1 つにする',
  'deck-list-emphasis-long': '一覧の強調の行が 40 字を超える。1 文、40 字までにする',
  'deck-text-wall': '段の文字（text）が 7 行以上か、1 行が 60 字を超える。list で見出しと説明に分けるか、短くする',
  'deck-list-stat-text': '一覧の数字（stat）に数字（0〜9）が無い。数字にするか、ふつうの行にする',
  'deck-list-stat-many': '一覧に数字（stat）が 5 つ以上続く。いちばん効く 4 つまでにする',
  'deck-list-flow-long': '一覧の流れ（flow）が 6 段以上ある。長い流れは steps か chevron の図にする',
  'deck-list-when-many': '一覧に年や時刻（when）の項目が 7 つ以上続く。長い年表は timeline の図にする',
  'deck-list-chips-many': '一覧のチップ（chips）が 11 個以上ある。10 個までに絞る',
  'deck-table-heavy': '表だけのスライドが続く（既定 3 枚）か、図のスライドの多く（既定 4 割）が表だけ。要点を図にし、全体の表は付録の節（"appendix": true）へ。値は deck の tableHeavy で変える',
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

/** What a figure shows, for the deck's checks (C5): its parts' names and, for a lone steps / chevron / pyramid, how many items. */
export interface FigureDigest {kinds: string[]; items?: number}

const ITEM_LISTS: Readonly<Record<string, string>> = {steps: 'items', chevron: 'steps', pyramid: 'layers'};

/**
 * The digest of a figure written as a JSON spec; undefined for a .ts figure (a path) or none.
 * shortcut: read from the spec, not the drawn figure (C5's figureDigest(laidOut)), so a .ts figure is not judged by D2 / D3 / D7; read the bands' part names if decks of .ts figures need them.
 */
export function specDigest(figure: unknown): FigureDigest | undefined {
  if (typeof figure !== 'object' || figure === null || Array.isArray(figure)) return undefined;
  const parts = (figure as {parts?: unknown}).parts;
  if (!Array.isArray(parts)) return undefined;
  const kinds = parts.map(p => String((p as {type?: unknown} | null)?.type));
  const only = parts.length === 1 ? parts[0] as Record<string, unknown> : undefined;
  const list = only && ITEM_LISTS[kinds[0] as string];
  const items = list && Array.isArray(only[list]) ? (only[list] as unknown[]).length : undefined;
  return {kinds, ...(items === undefined ? {} : {items})};
}

/** D7: the chart parts. A slide showing one needs its message somewhere. Tables (harvey, compare, checkSheet, matrix) are not charts. */
const CHARTS: ReadonlySet<string> = new Set(['bars', 'stackedBars', 'lines', 'combo', 'scatter', 'bubble', 'waterfall', 'tornado', 'histogram', 'boxplot', 'pareto', 'controlChart', 'mekko', 'treemap', 'sankey', 'radar', 'heatmap', 'forest', 'burndown', 'burnup', 'rangeBars', 'butterfly', 'strategyCanvas', 'funnel']);
/** D7: nouns ending in い: a title ending in one is not an adjective's conclusion. */
const I_NOUNS = ['違い', '扱い', '狙い', '伴い', '戦い', '願い', '思い', '問い', '誓い', '支払い', '手伝い', '見舞い', '付き合い', '間違い', 'ふるまい', '振る舞い', '迷い', '集い', '商い', '計らい', '装い', '住まい', '勢い', '色合い', '度合い', '話し合い', '取り扱い', '見合い', '気遣い', '使い'];
/** D7: the end of a title that names the kind of figure: with one, a が before it modifies a noun ("当社が占めるシェアの推移"). */
const FIGURE_NOUNS = /(?:推移|比較|内訳|構成|一覧|分布)$/u;
/** D7 (b): the end of a noun-ending conclusion: a number, a comparison or a change, then optionally に or へ. */
const NOUN_CONCLUSION = /(?:[0-9０-９][^\s]{0,3}|倍|割|[%％]|上回|下回|超|未満|上昇|低下|増加|減少|拡大|縮小|横ばい)[にへ]?$/u;
const JAPANESE = /[\p{scx=Hiragana}\p{scx=Katakana}\p{scx=Han}]/u;

/** D7: whether a title states a conclusion. An English title is taken as one (no rule for English yet, ADR 0095 D7). */
export function isConclusionTitle(title: string): boolean {
  let t = title.trim().replace(/[。．.！!]$/u, '');
  // notes in brackets, nested ones too (「（ただし関東（東京）のみ）」), innermost first
  for (let u = ''; u !== t;) { u = t; t = t.replace(/\s*[（(][^（）()]*[)）]/gu, '').trim(); }
  if (!JAPANESE.test(t)) return true;
  if (FIGURE_NOUNS.test(t)) return false;
  // (a) a predicate: a verb (う段), a past (た・だ), or an adjective's い that does not end a noun
  if (/[うくぐすつぬぶむるただず]$/u.test(t)) return true;
  if (/い$/u.test(t) && !/合い$/u.test(t) && !I_NOUNS.some(n => t.endsWith(n))) return true;
  // (b) a topic (は / が), then a number, a comparison or a change at the end
  // the topic's は / が follows a word (「はじめて」「がん」 start with one); a が that modifies a noun (「売上が大きい上位3社」) is not told apart
  return /[\p{scx=Han}\p{scx=Katakana}0-9０-９A-Za-z）)」][はが]/u.test(t) && NOUN_CONCLUSION.test(t);
}

// D3: a count put before what is counted. Made by the clean-room steps (ADR 0095「出どころとライセンス」); each noun's source is in the ADR.
const COUNT_JA = /(?<![第0-9０-９.．])([2-9２-９]|[1１][0-9０-９]|[二三四五六七八九十])\s*(?:つ|個|点|項目|本)\s*の?\s*(?:ポイント|理由|課題|要因|施策|視点|観点|教訓|要素|秘訣|コツ|原則|柱|法則|メリット|鍵|カギ|学び|提言|論点)\s*(?:[:：｜|—]|$)/u;
const COUNT_EN = /(?<![\d.,$])\b(two|three|four|five|six|seven|eight|nine|ten|[2-9]|1\d)\s+(?:(?:key|main|critical|core|essential|big|top|simple|important)\s+)?(?:takeaways|reasons|lessons|pillars|principles|tips|insights|factors|ways|secrets|keys|things|points|challenges|considerations|learnings)\b\s*(?:[:—|]|$|(?:for|to|behind|from|of)\b)/iu;
const NUMBER_WORDS: Readonly<Record<string, number>> = {二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10};
/** D3: the count a title puts first, or undefined. */
export function titleCount(title: string): number | undefined {
  const m = COUNT_JA.exec(title) ?? COUNT_EN.exec(title);
  if (!m) return undefined;
  const n = (m[1] as string).toLowerCase().replace(/[０-９]/gu, d => String(d.charCodeAt(0) - 0xff10));
  return NUMBER_WORDS[n] ?? Number(n);
}

/**
 * The fields of a spec whose strings are not text a reader sees: ids, references and enum values. Every other string is read, so a part's
 * own fields (a table's rows, a fmea's cause, a why tree's whys) need no list here. An enum value (muted, accent) holds no 。 and spells
 * itself the same way each time, so D9 and D30 do not see it.
 */
/**
 * ADR 0137 D8: a part's fields that are not text a reader sees, at any depth inside a part of that type: a terminal's commands, output,
 * prompts and shell are typed, not read (`shell: "powershell"` against a slide's 「PowerShell」 is no term variant). Keyed by the part's type
 * as ITEM_LISTS and CHARTS are.
 */
const PART_NOT_TEXT: Readonly<Record<string, ReadonlySet<string>>> = {terminal: new Set(['cmd', 'out', 'prompt', 'shell'])};
/** ADR 0137 D8: the kinds of a figure that is one window of its own; a slide holding only such figures is left out of deck-same-form. */
const OWN_WINDOW: ReadonlySet<string> = new Set(['terminal']);
const NOT_TEXT: ReadonlySet<string> = new Set(['type', 'id', 'ids', 'from', 'to', 'ref', 'tone', 'kind', 'shape', 'color', 'colour', 'icon', 'layout', 'align', 'side', 'dir', 'direction', 'style', 'status', 'state', 'level', 'unit', 'format', 'src', 'href', 'url', 'parent', 'group', 'lane', 'current', 'symbol', 'marker', 'code']);
/** D9, D30: the texts of a figure written as a JSON spec, with their places (`parts[0].items[1].body`); a comic's balloons are left out (D9). */
export function specTexts(figure: unknown): {text: string; at: string}[] {
  const out: {text: string; at: string}[] = [];
  const walk = (v: unknown, at: string, skip?: ReadonlySet<string>): void => {
    if (typeof v === 'string') { if (v.trim()) out.push({text: v, at}); return; }
    if (Array.isArray(v)) { v.forEach((x, i) => walk(x, `${at}[${i}]`, skip)); return; }
    if (typeof v !== 'object' || v === null) return;
    // a table's monospace cells and columns are code, as the figure's term-variant reads them (ADR 0138; {code} pieces are NOT_TEXT)
    const cols = 'columns' in v && Array.isArray(v.columns) ? v.columns as {mono?: unknown}[] : undefined;
    for (const [k, x] of Object.entries(v)) {
      if (NOT_TEXT.has(k) || skip?.has(k)) continue;
      if (cols && k === 'rows' && Array.isArray(x)) {
        x.forEach((row: unknown, r) => {
          const cells = Array.isArray(row) ? row : typeof row === 'object' && row !== null && 'cells' in row && Array.isArray(row.cells) ? row.cells as unknown[] : undefined;
          if (!cells) { walk(row, `${at}.rows[${r}]`, skip); return; }
          const base = Array.isArray(row) ? `${at}.rows[${r}]` : `${at}.rows[${r}].cells`;
          cells.forEach((c: unknown, j) => { if (((typeof c === 'object' && c !== null && 'mono' in c ? c.mono : undefined) ?? cols[j]?.mono) !== true) walk(c, `${base}[${j}]`, skip); });
        });
        continue;
      }
      walk(x, `${at}.${k}`, skip);
    }
  };
  const parts = (figure as {parts?: unknown} | null)?.parts;
  const notText = (p: unknown) => { const type = String((p as {type?: unknown} | null)?.type); return Object.hasOwn(PART_NOT_TEXT, type) ? PART_NOT_TEXT[type] : undefined; };
  if (Array.isArray(parts)) parts.forEach((p, i) => { if ((p as {type?: unknown} | null)?.type !== 'comic') walk(p, `parts[${i}]`, notText(p)); });
  return out;
}

/** D9: the sentences of a text: cut at 。！？ outside 「」 and (), a last piece of two characters or more counting as one. */
export function sentenceCount(text: string): number {
  let depth = 0, n = 0, since = 0;
  for (const ch of text) {
    if ('「『(（'.includes(ch)) depth++;
    else if ('」』)）'.includes(ch)) depth = Math.max(0, depth - 1);
    else if (depth === 0 && '。！？'.includes(ch)) { if (since > 0) n++; since = 0; continue; }
    if (!/\s/u.test(ch)) since++;
  }
  return n + (since >= 2 ? 1 : 0);
}

/** ADR 0127 D6: how long a list and its texts may be before the deck says so (characters without spaces), and a text column's lines. */
export const LIST_LIMITS = {items: 6, head: 16, text: 50, sub: 30, emphasis: 40, wallLines: 6, wallLine: 60, stats: 4, flow: 5, whens: 6, chips: 10} as const;
/** The characters of a text, spaces left out (「在庫の 3 つの数字」 is 9). */
const chars = (t: string): number => [...t.replace(/\s/gu, '')].length;
const clip = (t: string): string => t.length > 30 ? `${t.slice(0, 30)}…` : t;

/** ADR 0127 D6: what a column's or cell's list (`at`: `slides[i].columns[j]`) says to shorten; the texts of its items, with their places, for D9. */
function listFindings(list: readonly ListItem[], at: string, out: DeckFinding[]): {text: string; at: string}[] {
  const L = LIST_LIMITS, texts: {text: string; at: string}[] = [];
  if (list.length > L.items) out.push({rule: 'deck-list-many', severity: 'warn', path: `${at}.list`, message: `一覧に ${list.length} 項目ある。${L.items} 項目までに絞るか、2 枚に分ける`});
  const long = (t: string, where: string, limit: number, what: string) => {
    texts.push({text: t, at: where});
    if (chars(t) > limit) out.push({rule: 'deck-list-long', severity: 'info', path: where, message: `「${clip(t)}」は ${chars(t)} 字。${what}は ${limit} 字までを目安に短くし、残りはノートへ`});
  };
  /** How many items of `kind` run one after another from item k (counted at the first of a run only). */
  const runAt = (k: number, kind: string) => {
    if (k > 0 && kindOf(list[k - 1] as ListItem) === kind) return 0;
    let n = 0;
    while (k + n < list.length && kindOf(list[k + n] as ListItem) === kind) n++;
    return n;
  };
  const many = (rule: 'deck-list-stat-many' | 'deck-list-when-many', n: number, here: string, message: string) => out.push({rule, severity: 'info', path: here, message: message.replace('N', String(n))});
  list.forEach((it, k) => {
    const here = `${at}.list[${k}]`;
    if (typeof it === 'string') { long(unbulleted(it), here, L.text, '行'); return; }
    if ('stat' in it) {
      // a number is a number when it has a digit (「+15%」「¥3億」「約 200」); 「多数」「十分」 are not
      if (!/[0-9０-９]/u.test(it.stat)) out.push({rule: 'deck-list-stat-text', severity: 'warn', path: `${here}.stat`, message: `「${clip(it.stat)}」は数字でない。数字にするか、ふつうの行にする`});
      const n = runAt(k, 'stat');
      if (n > L.stats) many('deck-list-stat-many', n, here, `数字が N つ並ぶ。いちばん効く ${L.stats} つまでにする`);
      for (const [f, t] of [['unit', it.unit], ['text', it.text]] as const) if (t) texts.push({text: t, at: `${here}.${f}`});
      return;
    }
    if ('when' in it) {
      const n = runAt(k, 'when');
      if (n > L.whens) many('deck-list-when-many', n, here, '年表が N 行ある。timeline の図にする');
      if (it.head) long(it.head, `${here}.head`, L.head, '見出し');
      if (it.text) long(it.text, `${here}.text`, L.text, '説明');
      return;
    }
    if ('flow' in it) {
      if (it.flow.length > L.flow) out.push({rule: 'deck-list-flow-long', severity: 'info', path: `${here}.flow`, message: `流れが ${it.flow.length} 段ある。steps か chevron の図にする`});
      if (it.head) long(it.head, `${here}.head`, L.head, '見出し');
      return;
    }
    if ('chips' in it) {
      if (it.chips.length > L.chips) out.push({rule: 'deck-list-chips-many', severity: 'info', path: `${here}.chips`, message: `チップが ${it.chips.length} 個ある。${L.chips} 個までに絞る`});
      if (it.head) long(it.head, `${here}.head`, L.head, '見出し');
      return;
    }
    if (it.emphasis) {
      const all = [it.head, it.text].filter((t): t is string => !!t);
      for (const [f, t] of [['head', it.head], ['text', it.text]] as const) if (t) texts.push({text: t, at: `${here}.${f}`});
      const n = all.reduce((a, t) => a + chars(t), 0);
      if (n > L.emphasis) out.push({rule: 'deck-list-emphasis-long', severity: 'info', path: here, message: `強調の行が ${n} 字ある。1 文、${L.emphasis} 字までにする`});
    } else {
      if (it.head) long(it.head, `${here}.head`, L.head, '見出し');
      if (it.text) long(it.text, `${here}.text`, L.text, '説明');
    }
    (it.sub ?? []).forEach((t, m) => long(unbulleted(t), `${here}.sub[${m}]`, L.sub, '入れ子の行'));
  });
  return texts;
}

/** ADR 0127 D6: a text column or cell (written as text, not a list) of many lines or a long line: a list may say it better. */
function textWall(text: string, at: string): DeckFinding | null {
  const L = LIST_LIMITS, lines = text.split(/\r\n|\r|\n/).map(l => unbulleted(l.trim())).filter(Boolean), longest = Math.max(0, ...lines.map(chars));
  if (lines.length > L.wallLines) return {rule: 'deck-text-wall', severity: 'info', path: at, message: `段の文字が ${lines.length} 行ある。list で見出しと説明に分けるか、${L.wallLines} 行までにする`};
  if (longest > L.wallLine) return {rule: 'deck-text-wall', severity: 'info', path: at, message: `段の文字に ${longest} 字の行がある。list で見出しと説明に分けるか、1 行 ${L.wallLine} 字までにする`};
  return null;
}

/** D33: the parts that are tables, a slide whose every figure is only these being a slide of tables alone. */
const TABLES: ReadonlySet<string> = new Set(['table', 'compare', 'harvey', 'matrix', 'fmea', 'raci', 'qfd']);
/** D33: the defaults of the deck's tableHeavy. */
export const TABLE_HEAVY = {run: 3, share: 0.4} as const;
const APPENDIX_HINT = '付録の節に "appendix": true を付ければ、その節のスライドは数えなくなる';

/** D2: the least body slides, and the share of them one form may take before the deck reads as the same slide over and over. */
const SAME_FORM_MIN = 6, SAME_FORM_SHARE = 0.6;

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
 * from; without it a deck's own maps and agenda tables count as the writer's tables (D33). `accept` (the deck's, over the project's) keeps a finding but lowers it to info with the reason (C1).
 */
export function deckFindings(deck: DeckSpec, accept: Accept = {}, written: DeckSpec = deck): DeckFinding[] {
  const out: DeckFinding[] = [];
  /** D2: each body slide's form (the parts of its figure, or of each column or cell in order), null for a slide not judged. */
  const forms: (string | null)[] = [];
  /** D30: each slide's texts: its title, lead, callouts and its figures' texts. */
  const slideTexts: string[][] = [];
  /** D33: each slide as tables alone (true), as another figure slide (false), or not judged (null: a cover, no figure, a .ts figure, an appendix). */
  const tableOnly: (boolean | null)[] = [];
  // a slide's section carries on to the slides after it (ADR 0097 D2)
  const paths = slidePaths({sections: written.sections, slides: written.slides});
  deck.slides.forEach((s, i) => {
    const w = written.slides[i] as WrittenSlide | undefined, at = titlePath(w, i);
    // an agenda item's number (「K1 」) is the deck's, not the writer's
    const title = (w?.item !== undefined ? s.title?.replace(/^\S+\s/u, '') : s.title)?.trim();
    const cells = (s as {cells?: {figure?: unknown; text?: string; list?: ListItem[]}[]}).cells;
    const holders = s.columns ?? cells ?? (s.figure === undefined ? [] : [{figure: s.figure}]);
    const digests = holders.map(h => h.figure === undefined ? null : specDigest(h.figure));
    const holderAt = (k: number) => s.columns ? `slides[${i}].columns[${k}].figure` : cells ? `slides[${i}].cells[${k}].figure` : `slides[${i}].figure`;
    const figureTexts = holders.flatMap((h, k) => specTexts(h.figure).map(t => ({...t, at: `${holderAt(k)}.${t.at}`})));
    // D9: one box, one sentence
    for (const t of figureTexts) if (sentenceCount(t.text) >= 2) out.push({rule: 'text-two-sentences', severity: 'info', path: t.at, message: `「${t.text.length > 30 ? `${t.text.slice(0, 30)}…` : t.text}」に 2 文以上ある。要点の 1 文にし、説明はノートか別の箱へ`});
    // ADR 0127 D6: each list (as drawn: its {ref:…} replaced), its items' sentences; a text column the writer wrote as text
    const holderBase = (k: number) => `slides[${i}].${s.columns ? 'columns' : 'cells'}[${k}]`;
    const writtenHolders = (w as {columns?: {list?: unknown}[]; cells?: {list?: unknown}[]} | undefined);
    let emphases = 0;
    (holders as {text?: string; list?: ListItem[]}[]).forEach((h, k) => {
      if (h.list) {
        emphases += h.list.filter(isEmphasis).length;
        for (const t of listFindings(h.list, holderBase(k), out)) if (sentenceCount(t.text) >= 2) out.push({rule: 'text-two-sentences', severity: 'info', path: t.at, message: `「${clip(t.text)}」に 2 文以上ある。要点の 1 文にし、説明はノートか次の項目へ`});
      } else if (typeof h.text === 'string' && (s.columns || cells) && (writtenHolders?.columns ?? writtenHolders?.cells)?.[k]?.list === undefined) {
        const wall = textWall(h.text, `${holderBase(k)}.text`);
        if (wall) out.push(wall);
      }
    });
    if (emphases > 1) out.push({rule: 'deck-list-emphasis-many', severity: 'warn', path: `slides[${i}]`, message: `強調が ${emphases} か所ある。いちばん言いたい 1 つにする`});
    const own = holders as {text?: unknown; caption?: unknown}[], said = s as {answer?: unknown; callouts?: {text?: unknown; label?: unknown}[]};
    slideTexts.push([s.title, s.lead, said.answer, ...(said.callouts ?? []).flatMap(c => [c.text, c.label]), ...own.flatMap(h => [h.text, h.caption]), ...figureTexts.map(t => t.text)]
      .filter((t): t is string => typeof t === 'string'));
    // ADR 0137 D8: a slide whose every holder is a figure of one terminal alone is a terminal slide: counted in neither the share nor the whole
    const ownWindow = holders.length > 0 && digests.every(d => d?.kinds.length === 1 && OWN_WINDOW.has(d.kinds[0] as string));
    const judged = !isCover(s) && !ownWindow && holders.some(h => h.figure !== undefined) && !digests.includes(undefined);
    forms.push(judged ? digests.map(d => d ? d.kinds.join('+') : 'text').join(' | ') : null);
    // only what the writer wrote: a "here" slide's map or an agenda's table is the deck's, as for deck-title-count-mismatch
    const writersOwn = w !== undefined && ['figure', 'columns', 'cells'].some(k => k in w);
    const appendix = (paths[i] ?? []).some(x => x.appendix === true);
    tableOnly.push(judged && writersOwn && !appendix ? digests.every(d => !d || d.kinds.every(k => TABLES.has(k))) : null);
    // D7: a chart says nothing unless the slide does
    if (!isCover(s) && digests.some(d => d?.kinds.some(k => CHARTS.has(k))) && !s.lead && !(s as {answer?: string}).answer && !s.callouts?.length
      && !holders.some(h => (h as {text?: string}).text !== undefined) && !(title && isConclusionTitle(title))) {
      out.push({rule: 'deck-chart-no-message', severity: 'warn', path: title ? at : `slides[${i}]`, message: `チャートのスライドに言いたいことが無い${title ? `（タイトル「${title}」は結論の文でない）` : ''}。タイトルを結論の文にするか、lead か callouts に意味合いを書く`});
    }
    if (!title || isCover(s)) return;
    const count = titleCount(title);
    if (count !== undefined) {
      out.push({rule: 'deck-title-count', severity: 'info', path: at, message: `タイトル「${title}」が中身の個数を先に示す。結論を書き、数は中身から決める`});
      // only a figure the writer wrote: a "here" slide's map counts the deck's parts, not what its title counts
      const own = w !== undefined && ['figure', 'columns', 'cells'].some(k => k in w);
      const items = own && digests.length === 1 ? digests[0]?.items : undefined;
      if (items !== undefined && items !== count) out.push({rule: 'deck-title-count-mismatch', severity: 'warn', path: at, message: `タイトルは ${count} つと言うが、図の項目は ${items} つ`});
    }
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
  // D30: a spelling that differs across slides (one slide's own variants are its figure's term-variant)
  // the words of each slide whole (「ユーザー」 does not hold 「ユーザ」), as termVariants reads them
  const words = slideTexts.map(ts => new Set(ts.flatMap(termWords)));
  for (const v of termVariants(slideTexts.flat())) {
    const on = (w: string) => words.flatMap((ws, i) => ws.has(w) ? [i + 1] : []);
    // within one slide only: a figure's term-variant, or the writer's own choice on that slide
    if (new Set(v.flatMap(on)).size < 2) continue;
    out.push({rule: 'deck-term-variant', severity: 'warn', path: 'slides', message: `同じ語の表記がスライドをまたいで揺れている: ${v.map(w => `「${w}」（${on(w).join('・')} 枚目）`).join('、')}。1 つに揃える`});
  }
  // D33: tables alone, several in a row (any slide not judged breaks the run) or a large share of the figure slides
  const limits = {...TABLE_HEAVY, ...written.tableHeavy};
  for (let i = 0; i < tableOnly.length;) {
    let n = 0;
    while (tableOnly[i + n] === true) n++;
    if (n >= limits.run) out.push({rule: 'deck-table-heavy', severity: 'warn', path: `slides[${i}]`, message: `表だけのスライドが ${n} 枚続く（${i + 1}〜${i + n} 枚目）。要点を図にし、全体の表は付録へ。${APPENDIX_HINT}`});
    i += Math.max(n, 1);
  }
  const figureSlides = tableOnly.filter(t => t !== null), tables = figureSlides.filter(t => t).length;
  if (figureSlides.length >= SAME_FORM_MIN && tables >= limits.share * figureSlides.length - 1e-9) {
    out.push({rule: 'deck-table-heavy', severity: 'warn', path: 'slides', message: `図のスライド ${figureSlides.length} 枚のうち ${tables} 枚（${Math.round(100 * tables / figureSlides.length)}%）が表だけ。要点を図にし、全体の表は付録へ。${APPENDIX_HINT}`});
  }
  // D2: a long deck where most body slides take one form
  const body = forms.filter((f): f is string => f !== null);
  const counts = new Map<string, number>();
  for (const f of body) counts.set(f, (counts.get(f) ?? 0) + 1);
  const [form, most] = [...counts].sort((a, b) => b[1] - a[1])[0] ?? ['', 0];
  if (body.length >= SAME_FORM_MIN && most >= SAME_FORM_SHARE * body.length) {
    const pages = forms.flatMap((f, i) => f === form ? [i + 1] : []);
    out.push({rule: 'deck-same-form', severity: 'info', path: 'slides', message: `図のある本文のスライド ${body.length} 枚のうち ${most} 枚が同じ見せ方（${form}。${pages.length > 8 ? `${pages.slice(0, 8).join('・')} 枚目ほか` : `${pages.join('・')} 枚目`}）。別の論点は見せ方を変える。比べるための繰り返しなら accept で理由を書く`});
  }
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
  const withAccept = (f: unknown) => {
    if (typeof f !== 'object' || f === null || Array.isArray(f)) return f;
    const own = (f as {accept?: Accept}).accept ?? {};
    // the figure's own ids first, then the deck's while they fit the figure's limit: a valid figure in a valid deck stays valid
    const room = FIGURE_ACCEPT_MAX - Object.keys(own).length, more = Object.entries(given).filter(([id]) => !Object.hasOwn(own, id)).slice(0, Math.max(0, room));
    return {...f, accept: {...Object.fromEntries(more), ...own}};
  };
  const holders = (list: unknown) => Array.isArray(list) ? list.map(c => typeof c === 'object' && c !== null && 'figure' in c ? {...c, figure: withAccept((c as {figure: unknown}).figure)} : c) : list;
  const deck = input as unknown as AcceptingDeck;
  return {...deck, slides: deck.slides.map(s => ({...s,
    ...('figure' in s ? {figure: withAccept(s.figure)} : {}),
    ...(s.columns ? {columns: holders(s.columns)} : {}),
    ...('cells' in s ? {cells: holders((s as {cells?: unknown}).cells)} : {}),
  }))} as T;
}
