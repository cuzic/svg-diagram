import type {TagTone} from '../types/core.ts';

/**
 * ADR 0087 D3/D5: at most `max` tags of 1 to `maxLen` characters (code points), each a string or {text, tone}. `who` is what the
 * message starts with ("cloud(): 箱 C の"). Checked once in the DSL, not while the layout tries widths.
 * (tree() keeps its own English check: sharing this one would grow the mindmap bundle past its budget.)
 */
export function checkTags(tags: unknown, max: number, maxLen: number, who: string): void {
  const form = `${who}札は ['推測'] か [{text, tone?}] の形`;
  if (!Array.isArray(tags)) throw new Error(form);
  if (tags.length > max) throw new Error(`${who}札は ${max} つまで。減らしてください`);
  for (const t of tags as (string | {text?: unknown; tone?: unknown} | null)[]) {
    const text = typeof t === 'string' ? t : t && typeof t === 'object' ? t.text : undefined, tone = typeof t === 'object' ? t?.tone : undefined;
    if (typeof text !== 'string' || !text.trim() || (tone !== undefined && !['accent', 'muted', 'danger'].includes(tone as TagTone))) throw new Error(form);
    if ([...text].length > maxLen) throw new Error(`${who}札「${text}」は ${maxLen} 文字まで。短くしてください`);
  }
}
