// Browser chat rendering (ADR 0074 D7): place the chat with the diagram pipeline, then fill the blanks of that SVG with the values, as renderComic does.
// The blanks are the same size and drawn the same in both, so a value filled in a comic shows identically in its chat.
import { isLaidOutChat } from '../bands/chat.js';
import { chat } from '../dsl/chat.js';
import { diagram } from '../dsl/diagram.js';
import { replaceComicFragment } from '../comic/render.js';
import { dialogueValueFindings, valueAtoms } from '../comic/slot-values.js';
import { renderInBrowser } from '../web.js';
import { CHAT_W } from './constants.js';
import { renderChatBand } from './emit.js';
import { qualify, scopeOf } from '../scope-name.js';
export async function renderChat(sheet, opts) {
    if (typeof opts?.measure !== 'function')
        throw new Error('renderChat: opts.measure に文字幅の測定関数を渡してください');
    const { measure, nodeIds } = opts;
    const values = { ...opts.values };
    const band = chat(sheet, {
        ...(opts.characters === undefined ? {} : { characters: opts.characters }), ...(opts.self === undefined ? {} : { self: opts.self }), ...(opts.width === undefined ? {} : { width: opts.width }), ...(opts.fontSize === undefined ? {} : { fontSize: opts.fontSize }),
        ...(opts.separators === undefined ? {} : { separators: opts.separators }), ...(opts.input === undefined ? {} : { input: opts.input }),
    });
    const pad = 20;
    const base = await renderInBrowser(diagram({ theme: 'blue', title: band.sheet.title, legend: false, width: (band.width ?? CHAT_W) + 2 * pad, pad }).add(band), { measure, ...(nodeIds === undefined ? {} : { nodeIds }) });
    const laid = base.laidOut.laidOut.find(isLaidOutChat);
    if (!laid)
        throw new Error('renderChat: 配置したチャットの帯が見つかりません。台詞を確認してください');
    const emitted = nodeIds ? { ...laid, nodeIds: true } : laid;
    const memo = new Map();
    const key = (text, size, weight, font) => JSON.stringify([text, size, weight, font]);
    for (const req of valueAtoms(laid, values)) {
        const k = key(req.text, req.size, req.weight, req.font);
        if (!memo.has(k))
            memo.set(k, Promise.resolve().then(() => measure(req)));
    }
    const measured = new Map(await Promise.all([...memo].map(async ([k, answer]) => [k, await answer])));
    const widthOf = (text, size, weight, font) => {
        const answer = measured.get(key(text, size, weight, font));
        if (!answer)
            throw new Error(`renderChat: "${text}" (${size}px) の幅がありません。測定関数を確認してください`);
        return answer.w;
    };
    const svg = replaceComicFragment(base.svg, renderChatBand(emitted), renderChatBand(emitted, values, widthOf));
    const scope = scopeOf(laid), name = (id) => qualify(scope, id);
    const rect = ({ x, y, w, h }) => ({ x, y, w, h });
    return {
        ...base,
        svg,
        findings: dialogueValueFindings(band.sheet.dialogue, laid, values, widthOf),
        geometry: {
            bubbles: Object.fromEntries(laid.bubbles.map(b => [name(b.id), rect(b)])),
            slots: Object.fromEntries(laid.bubbles.flatMap(b => b.slots.map(s => [name(s.id), rect(s)]))),
        },
    };
}
