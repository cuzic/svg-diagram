import {fromSources} from './finding-rules.ts';
import type {SourceRef} from './source-ref.ts';
import {locatedTexts} from './term-rules.ts';
import type {Band} from './types/index.ts';
import type {Finding} from './types/verdicts.ts';

function bounded(marker: RegExp): RegExp {
  // Whitespace after a marker is allowed only up to the end of its line.
  return new RegExp(String.raw`(?<![\p{sc=Latin}\p{Nd}])(?:${marker.source})(?=[^\S\n]*(?:\n|$)|[、。，．,.（(\[「『）)\]」』:：?？!！→←⇒])`, 'u');
}

const PLACEHOLDERS: readonly {pattern: RegExp; spelling?: string}[] = [
  {pattern: bounded(/TBD/)}, // Common software and editorial marker for content to be determined.
  {pattern: bounded(/TODO/)}, // Common software and editorial marker for work still to do.
  {pattern: bounded(/XXX/)}, // Common software and editorial marker for content requiring attention.
  {pattern: bounded(/(?:xx|XX)%/), spelling: 'xx%'}, // Mask for a percentage whose value is unknown.
  {pattern: /○○/}, // Conventional Japanese mask for an unspecified word or name.
  {pattern: /◯◯/}, // Alternate circle glyph in the conventional Japanese mask.
  {pattern: bounded(/\?{3}|？{3}/), spelling: '???'}, // Question marks used for undecided content.
  {pattern: /lorem ipsum/i}, // Conventional dummy text in typesetting.
];

export function placeholderFindings(bands: readonly Band[]): Finding[] {
  const fields = locatedTexts(bands);
  return PLACEHOLDERS.flatMap(({pattern, spelling}): Finding[] => {
    let matched: string | undefined;
    const refs: (SourceRef | undefined)[] = [];
    for (const {text, loc} of fields) {
      const match = pattern.exec(text);
      if (match) {
        matched ??= match[0];
        refs.push(loc);
      }
    }
    return matched === undefined ? [] : [{
      ...fromSources(refs), rule: 'text-placeholder', severity: 'warn',
      message: `仮の文字「${spelling ?? matched}」が残っている。中身を書くか、その文字を消す`,
    }];
  });
}
