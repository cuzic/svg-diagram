import {fromSources} from './finding-rules.ts';
import type {SourceRef} from './source-ref.ts';
import {locatedTexts} from './term-rules.ts';
import type {Band} from './types/index.ts';
import type {Finding} from './types/verdicts.ts';

// TBD: common software and editorial marker for content to be determined.
// TODO: common software and editorial marker for work still to do.
// XXX: common software and editorial marker for content requiring attention.
// xx%: mask for a percentage whose value is unknown.
// ○○: conventional Japanese mask for an unspecified word or name.
// ◯◯: alternate circle glyph in the conventional Japanese mask.
// ???: question marks used for undecided content.
// lorem ipsum: conventional dummy text in typesetting.
const PLACEHOLDERS = /(?<![\p{sc=Latin}\p{Nd}])(?:(TBD)|(TODO)|(XXX)|((?:xx|XX)%)|(○○)|(◯◯)|(\?{3}|？{3})|([lL][oO][rR][eE][mM] [iI][pP][sS][uU][mM]))(?=\s*$|[、。，．,.)）\]」』:：])/gu;

export function placeholderFindings(bands: readonly Band[]): Finding[] {
  const hits: [text: string, refs: (SourceRef | undefined)[]][] = [];
  for (const {text, loc} of locatedTexts(bands)) {
    for (const match of text.matchAll(PLACEHOLDERS)) {
      // The matching capture group identifies the placeholder and preserves list order.
      const index = match.indexOf(match[0], 1);
      const [, refs] = hits[index] ??= [match[0], []];
      refs.push(loc);
    }
  }
  return hits.flatMap(([text, refs]) => ({
    ...fromSources(refs), rule: 'text-placeholder', severity: 'warn',
    message: `仮の文字「${text}」が残っている。中身を書くか、その文字を消す`,
  }));
}
