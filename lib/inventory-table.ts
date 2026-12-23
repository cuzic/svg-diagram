// ADR 0120 D5: a table's cells as framed text. Its whole rectangle stays in the inventory (`whole`, as before) and each cell with
// text adds a `framed-text` item: its lines as renderTable draws them, inside the rules around the cell.
import {LH_EM} from './emit-common.ts';
import {whole, type InventoryContext} from './inventory-core.ts';
import {TBL} from './layout-table.ts';
import type {InventoryItem} from './types/inventory.ts';
import type {LaidOutTable} from './types/sequence-table-swimlane.ts';

/** Half the drawn widths (renderTable): the outer border 2.5, the row and column rules 2, the row heading's divider 3. */
const OUTER = 1.25, RULE = 1, DIVIDER = 1.5;

export function tableItems(band: LaidOutTable, ctx: InventoryContext): InventoryItem[] {
  const items = whole(band, ctx), titled = !!band.titleBar, last = band.rows.length - 1, firstBody = band.rows.findIndex(r => !r.header);
  band.rows.forEach((row, r) => row.cells.forEach((c, i) => {
    if (!c.lines.length) return;
    const size = band.bodySize, indent = c.icon !== undefined ? TBL.iconSize + TBL.iconGap : 0;
    const left = c.x + TBL.padX + indent, right = c.x + c.w - TBL.padX;
    const anchor = c.align === 'center' ? 'middle' as const : c.align === 'right' ? 'end' as const : 'start' as const;
    const x = Math.round(c.align === 'center' ? (left + right) / 2 : c.align === 'right' ? right : left);
    const font = c.mono ? 'mono' as const : 'sans' as const, weight = c.bold ? 700 : 400;
    // a line with inline code (ADR 0138): its pieces, each in its own face
    const lines = c.lines.map((text, k) => ({x, y: Math.round(c.top + size + k * size * LH_EM), anchor, size, runs: c.lineSpans?.[k]?.map(sp => ({text: sp.text, weight, font: sp.code ? 'mono' as const : font})) ?? [{text, weight, font}]}));
    const lx = i === 0 ? OUTER : band.rowHeader && i === 1 && r >= firstBody && firstBody >= 0 ? DIVIDER : RULE;
    const rx = i === row.cells.length - 1 ? OUTER : band.rowHeader && i === 0 && r >= firstBody && firstBody >= 0 ? DIVIDER : RULE;
    const ty = r === 0 && !titled ? OUTER : RULE, by = r === last ? OUTER : RULE;
    items.push({kind: 'framed-text', owner: `${ctx.owner}/${r},${i}`, size, lines,
      frame: {x: c.x + lx, y: row.y + ty, w: c.w - lx - rx, h: row.h - ty - by}, ruled: {left: true, right: true, top: true, bottom: true}});
  }));
  return items;
}
