// Pass 1 of the layout: the Latin runs of the literal text at the bubble size (and each of their characters: a word wider than the column is broken per
// character), and the speakers' names beside their faces.
import { splitAtoms } from '../atoms.js';
import { FONT, metricsOf } from '../comic/constants.js';
import { parseTemplate } from '../comic/template.js';
import { isFullWidth } from '../comic/width.js';
export function chatMeasure(band) {
    const font = band.fontSize ?? FONT;
    const out = [];
    for (const d of band.sheet.dialogue) {
        for (const part of parseTemplate(d.tpl))
            if ('lit' in part)
                for (const a of splitAtoms(part.lit))
                    if (!isFullWidth(a)) {
                        out.push([a, font, 400, 'sans']);
                        for (const ch of a)
                            if (ch !== a)
                                out.push([ch, font, 400, 'sans']);
                    }
    }
    for (const c of Object.values(band.sheet.cast))
        for (const a of splitAtoms(c.name))
            if (!isFullWidth(a))
                out.push([a, metricsOf(font).slotFont, 400, 'sans']);
    return out;
}
