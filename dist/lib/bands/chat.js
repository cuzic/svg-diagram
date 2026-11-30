import { band } from '../band-def.js';
import { texts } from '../band-text-sizes.js';
import { renderChatBand } from '../chat/emit.js';
import { layoutChat } from '../chat/layout.js';
import { chatMeasure } from '../chat/measure.js';
import { chatRuleDocs, comicAcceptHint, comicAdvice, comicProblems, comicRuleDocs } from '../comic/findings.js';
import { parseTemplate, slotIdsOf } from '../comic/template.js';
import { chat as build } from '../dsl/chat.js';
import { appendPlacedBand } from '../layout-placed.js';
import { chatRects } from '../verify-chat-rects.js';
const definition = {
    type: 'chat',
    textSizes: texts,
    internal: true,
    ids({ sheet }) {
        const ids = new Set();
        for (const m of sheet.dialogue) {
            ids.add(m.id);
            for (const slot of slotIdsOf(parseTemplate(m.tpl, `chat(): ${m.id}`)))
                ids.add(slot);
        }
        return [...ids];
    },
    layout(data, ctx, x, w) {
        const laid = layoutChat(data, x, ctx.originOf(data, ctx.y), w, ctx.widthOf);
        appendPlacedBand(data, laid, ctx, 'a chat takes an id that another anchor already has', 'a chat message or blank takes an id that another anchor already has');
    },
    measure(data, { atoms }) {
        for (const [text, size, weight, font] of chatMeasure(data))
            atoms(text, size, weight, font);
    },
    emit: laid => renderChatBand(laid),
    nameNodes: laid => ({ ...laid, nodeIds: true }),
    nodeIds: 'self',
    rectsQualified: true,
    rules: { ...comicRuleDocs, ...chatRuleDocs },
    verify: {
        rects: chatRects,
        layoutFindings: comicAdvice,
        check: laid => comicProblems(laid, 'chat'),
        acceptHint: comicAcceptHint,
    },
};
/** Builds a chat band for renderBands(). */
export function chat(sheet, opts) {
    const data = build(sheet, opts);
    return band(definition, data);
}
/** @internal The placed chat among the placed bands. */
export const isLaidOutChat = (b) => b.type === 'chat';
/** @internal Definition used by the full renderer. */
export const chatDefinition = definition;
