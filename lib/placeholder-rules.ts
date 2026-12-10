import {fromSources} from './finding-rules.ts';
import type {SourceRef} from './source-ref.ts';
import {locatedTexts} from './term-rules.ts';
import type {Band} from './types/index.ts';
import type {Finding} from './types/verdicts.ts';

// A period can terminate an editorial marker unless it starts an alphanumeric suffix.
// A pair of circles within a rating is not a placeholder.
const PLACEHOLDERS = /(?<![\p{sc=Latin}\p{Nd}])(?:TBD|TODO|XXX|(?:xx|XX)%|\?{3}|？{3})(?=[^\S\n]*(?:\n|$)|[、。，,()（）[\]［］{}｛｝「」『』【】〔〕〈〉《》<>:：?？!！→←⇒]|[.．](?![\p{sc=Latin}\p{Nd}]))|(?<![●○◯◎△×▲])(?:○○|◯◯)(?![●○◯◎△×▲])|[lL][oO][rR][eE][mM] [iI][pP][sS][uU][mM]/gu;

const MARKER_ORDER = [
  'tbd', // Common software and editorial marker for content to be determined.
  'todo', // Common software and editorial marker for work still to do.
  'xxx', // Common software and editorial marker for content requiring attention.
  'xx%', // Mask for a percentage whose value is unknown.
  '○○', // Conventional Japanese mask for an unspecified word or name.
  '◯◯', // Alternate circle glyph in the conventional Japanese mask.
  '???', // Question marks used for undecided content.
  'lorem ipsum', // Conventional dummy text in typesetting.
];

export function placeholderFindings(bands: readonly Band[]): Finding[] {
  const hits = new Map<string, {spelling: string; refs: (SourceRef | undefined)[]}>();
  for (const {text, loc} of locatedTexts(bands)) {
    for (const [marker] of text.matchAll(PLACEHOLDERS)) {
      if (marker === 'TODO' && text.trim() === marker) continue;
      const key = marker === '？？？' ? '???' : marker.toLowerCase();
      let hit = hits.get(key);
      if (!hit) {
        hit = {spelling: key === 'xx%' || key === '???' || key === 'lorem ipsum' ? key : marker, refs: []};
        hits.set(key, hit);
      }
      hit.refs.push(loc);
    }
  }
  return MARKER_ORDER.flatMap((key): Finding[] => {
    const hit = hits.get(key);
    return hit ? [{
      ...fromSources(hit.refs), rule: 'text-placeholder', severity: 'warn',
      message: `仮の文字「${hit.spelling}」が残っている。中身を書くか、その文字を消す`,
    }] : [];
  });
}
