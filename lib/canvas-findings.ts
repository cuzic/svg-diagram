import {MIN_FONT_SIZE} from './tokens.ts';
import type {SlideCanvas} from './types/core.ts';
import type {Finding} from './types/verdicts.ts';

export function canvasFindings(canvas: SlideCanvas, min: number, contentHeight: number | undefined, sources: readonly string[] = []): Finding[] {
  const out: Finding[] = [];
  if (canvas.minText < MIN_FONT_SIZE) out.push({rule: 'font-floor-lowered', severity: 'info', message: `文字の下限を ${MIN_FONT_SIZE}px から ${canvas.minText}px に下げている(最小の文字 ${min}px)。キャンバスは 1:1 で読まれる前提。投影には向かない`});
  if (min < canvas.minText) out.push({rule: 'slide-min-text', severity: 'warn', message: `最小の文字が ${min}px${sources.length ? `(${[...sources.slice(0, 5), ...(sources.length > 5 ? [`ほか ${sources.length - 5} 件`] : [])].join('、')})` : ''}。スライド用キャンバスは ${canvas.minText}px 以上(その文字を大きくするか、減らす)`});
  if (contentHeight !== undefined && contentHeight > canvas.height) out.push({rule: 'slide-canvas-overflow', severity: 'warn', message: `内容の高さ ${contentHeight}px が、キャンバスの高さ ${canvas.height}px を超える。行・文字を減らすか、図を分ける`});
  return out;
}

/** ADR 0144 D1: a document figure with a text scale, and text that did not grow with it (`sources`: smallTextSources below round(14 × scale)). */
export function docSmallTextFindings(textScale: number, sources: readonly string[]): Finding[] {
  if (!sources.length) return [];
  const listed = [...sources.slice(0, 5), ...(sources.length > 5 ? [`ほか ${sources.length - 5} 件`] : [])].join('、');
  return [{rule: 'doc-small-text', severity: 'info', message: `文字の倍率 ${textScale} に従わない部品の文字が ${Math.round(14 * textScale)}px より小さい(${listed})。これらの部品はまだ倍率に従わない(README の textScale)。読めるなら accept で許す`}];
}
