// ADR 0122: a small reader for the DrawingML this repository writes (no DTD, no CDATA, no processing instructions inside).
// Comments are kept as nodes: read.ts marks where each band starts and ends with them.
import {must} from '../must.ts';

export interface El {name: string; attrs: Record<string, string>; children: Node[]}
export type Node = El | {text: string} | {comment: string};

const ENT: Record<string, string> = {amp: '&', lt: '<', gt: '>', quot: '"', apos: "'"};
export const unescapeXml = (s: string): string => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) =>
  e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENT[e] ?? m);

export function parse(xml: string): El {
  const root: El = {name: '#root', attrs: {}, children: []};
  const stack: El[] = [root];
  const re = /<!--([\s\S]*?)-->|<\?[\s\S]*?\?>|<\/([\w:.-]+)\s*>|<([\w:.-]+)((?:\s+[\w:.-]+="[^"]*")*)\s*(\/?)>|([^<]+)/g;
  for (let m = re.exec(xml); m; m = re.exec(xml)) {
    const top = must(stack[stack.length - 1]);
    if (m[1] !== undefined) top.children.push({comment: m[1]});
    else if (m[2]) { if (stack.length > 1) stack.pop(); }
    else if (m[3]) {
      const attrs: Record<string, string> = {};
      for (const a of (m[4] ?? '').matchAll(/([\w:.-]+)="([^"]*)"/g)) attrs[must(a[1])] = unescapeXml(must(a[2]));
      const el: El = {name: m[3], attrs, children: []};
      top.children.push(el);
      if (!m[5]) stack.push(el);
    } else if (m[6]?.trim()) top.children.push({text: unescapeXml(must(m[6]))});
  }
  return root;
}

export const isEl = (n: Node | undefined): n is El => !!n && 'name' in n;
export const kids = (e: El | undefined, name?: string): El[] => (e?.children ?? []).filter(isEl).filter(c => name === undefined || c.name === name);
export const kid = (e: El | undefined, name: string): El | undefined => kids(e, name)[0];
/** The first descendant along a path of names. */
export const at = (e: El | undefined, ...path: string[]): El | undefined => path.reduce<El | undefined>((n, p) => kid(n, p), e);
export const textOf = (e: El): string => e.children.map(c => 'text' in c ? c.text : isEl(c) ? textOf(c) : '').join('');
