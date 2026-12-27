import {at} from './finding-rules.ts';
import {toneStyle} from './tokens.ts';
import type {ToneEnv} from './tokens.ts';
import type {LaidOutTable, TableBand} from './types/sequence-table-swimlane.ts';
import type {Finding} from './types/verdicts.ts';

export const tableRules = /* @__PURE__ */ Object.freeze({
  'rowheader-tone-collides': {doc: '表の行ラベル（rowHeader）と同じ塗り（soft）の行トーンがある', scope: 'band'},
  'semantic-table-warning': {doc: '意味付き表の入力に注意点がある（例: RACI の空の役割列）', scope: 'band'},
  'table-sum-mismatch': {doc: '表の「合計」行・列の値が、並ぶ値の和と合わない（丸めで説明できる差は除く）', scope: 'band'},
  'table-share-not-100': {doc: '表の「構成比」「割合」の列が、合計 100% にならない', scope: 'band'},
  'table-note-rows': {doc: '表の注の行（{note}）が、セルの行より多い（表より箇条書きが向いている）', scope: 'band'},
} as const);

export function semanticTableFindings(b: TableBand): Finding[] {
  return (b.semanticWarnings ?? []).map(message => ({...at(b), rule: 'semantic-table-warning', severity: 'warn', message}));
}

// more note rows (ADR 0138) than rows of cells: the notes carry the content, which reads better as a list
export function noteRowFindings(b: TableBand): Finding[] {
  const notes = b.rows.filter(r => 'note' in r).length;
  if (!notes || notes <= b.rows.length - notes) return [];
  return [{...at(b), rule: 'table-note-rows', severity: 'warn', message: `表の注の行が ${notes} 行で、セルの行（${b.rows.length - notes} 行）より多い。注を表の外の箇条書きやキャプションにするか、注をセルの行にまとめる`}];
}

// rowHeader paints the heading cell soft, so a row with the same fill loses the distinction.
export function rowHeaderFindings(b: LaidOutTable, tones: ToneEnv): Finding[] {
  if (!b.rowHeader) return [];
  const rows = b.rows.filter(r => !r.header && !r.note && toneStyle(tones, r.tone).fill === 'soft');
  if (!rows.length) return [];
  const names = rows.slice(0, 4).map(r => `「${(r.cells[0]?.lines[0] ?? '').slice(0, 12)}」`).join('');
  return [{...at(b), rule: 'rowheader-tone-collides', severity: 'warn', message: `表の行ラベルは soft で塗るが、${names}${rows.length > 4 ? ` ほか ${rows.length - 4} 行` : ''}は行のトーン（${[...new Set(rows.map(r => r.tone))].join('・')}）も soft なので、行ラベルと本文の塗りが同じになる。muted / changed / 太字の文字などに変えるか、行のトーンを外す`}];
}
