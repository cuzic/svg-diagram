/**
 * ADR 0087 D3/D5: at most `max` tags of 1 to `maxLen` characters (code points), each a string or {text, tone}. `who` is what the
 * message starts with ("cloud(): 箱 C の"). Checked once in the DSL, not while the layout tries widths.
 * (tree() keeps its own English check: sharing this one would grow the mindmap bundle past its budget.)
 */
export declare function checkTags(tags: unknown, max: number, maxLen: number, who: string): void;
