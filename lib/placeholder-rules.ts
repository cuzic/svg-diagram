import {fromSources} from './finding-rules.ts';
import type {SourceRef} from './source-ref.ts';
import {locatedTexts} from './term-rules.ts';
import type {Band} from './types/index.ts';
import type {Finding} from './types/verdicts.ts';

const DELIMITER = /[、。，,.．…・/／()（）[\]［］{}｛｝「」『』【】〔〕〈〉《》<>:：?？!！→←⇒]/u;
const RATING_MARK = /[●○◯◎△×▲]/u;
// Consume the whole rating before looking for placeholders. Only the placeholder branch captures.
const RATING = String.raw`(?<!${RATING_MARK.source})${RATING_MARK.source}*[●◎]${RATING_MARK.source}*`;
const BOUNDED_MARKER = /(?<![\p{sc=Latin}\p{Nd}])(?:TBD|TODO|XXX|(?:xx|XX)%|\?{3}|？{3})/u;
const MARKER_END = String.raw`(?=[^\S\n]*(?:\n|$)|${DELIMITER.source})(?![.．][a-z]{2,4}(?=$|\s|${DELIMITER.source}))`;
const BARE_TODO = /(?<=^\s*)[tT][oO][dD][oO](?=\s*$)/u;
const UNBOUNDED_MARKER = /○○|◯◯|[lL][oO][rR][eE][mM] [iI][pP][sS][uU][mM]/u;
const PLACEHOLDERS = new RegExp(`${RATING}|(${BOUNDED_MARKER.source}${MARKER_END}|${BARE_TODO.source}|${UNBOUNDED_MARKER.source})`, 'gu');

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
  for (const {text, loc, heading} of locatedTexts(bands, true)) {
    if (heading && /^todo$/i.test(text.trim())) continue;
    for (const [, marker] of text.matchAll(PLACEHOLDERS)) {
      if (!marker) continue;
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
