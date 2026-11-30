import { BOX_TONE, MAX_NODE_WIDTH, list, object, oneOf, text, withoutType } from '../spec-kit.js';
/** ADR 0087 D7: a box is a string or {text, tone?, dashed?, tags?} (tags: at most 2; maxLength 8 UTF-16 units, the 4 code points are checked by check()). */
const box = (description) => ({ oneOf: [text(description), object({
            text: text(description), tone: BOX_TONE,
            dashed: { type: 'boolean', description: 'true: a dashed frame, false: a solid one (default: the tone\'s own).' },
            tags: tags(),
        }, ['text'], 'A box with its own look: mark an inferred one with tone: muted, dashed: true and a tag.')] });
/** At most 2 tags, each a string or {text, tone?}. maxLength is in UTF-16 units (8); the 4 code points are checked by check(). */
const TAG = { type: 'string', minLength: 1, maxLength: 8, description: '4 characters at most (maxLength counts UTF-16 units).' };
const tags = () => list({ oneOf: [TAG, object({ text: TAG, tone: oneOf('accent', 'muted', 'danger') }, ['text'])] }, 2);
/** The tags over 4 code points, with the place in the spec. */
const checkTagLengths = (tags, path, issues) => {
    if (Array.isArray(tags))
        tags.forEach((t, i) => {
            const s = typeof t === 'string' ? t : t?.['text'], n = typeof s === 'string' ? [...s].length : 0;
            if (n > 4)
                issues.push({ path: `${path}[${i}]`, message: `札「${s}」は ${n} 文字です(4 文字まで)。短くするか、本文に書いてください` });
        });
};
export function defineCloudPart(builder) {
    return {
        type: 'cloud',
        description: 'A Theory of Constraints conflict cloud (evaporating cloud): the common objective A, the needs B and C, and the conflicting wants D and D2. B needs D, C needs D2. List the assumptions behind an arrow, and the injection that makes one false.',
        schema: object({
            type: { const: 'cloud' },
            a: box('The common objective.'),
            b: box('The need that D serves.'),
            c: box('The need that D2 serves.'),
            d: box('One side of the conflict.'),
            d2: box('The other side of the conflict.'),
            assumptions: list(object({
                on: { ...oneOf('ab', 'ac', 'bd', 'cd', 'dd'), description: 'The arrow: ab = B to A, ac = C to A, bd = D to B, cd = D2 to C, dd = the conflict between D and D2.' },
                text: text('Written so that it reads as a belief that could be false.'),
                injection: text('A change that makes the assumption false.'),
                tone: { ...oneOf('plain', 'muted'), description: 'muted: the number, text and injection in grey (an inferred assumption).' },
                tags: tags(),
            }, ['on', 'text']), 12),
            conflictLabel: text('A word on the conflict arrow.', 20),
            maxNodeW: MAX_NODE_WIDTH,
        }, ['type', 'a', 'b', 'c', 'd', 'd2']),
        example: { type: 'cloud', a: '製品を成功させる', b: '品質を確保する', c: '市場機会を逃さない', d: '検証に時間をかける', d2: '早くリリースする', assumptions: [{ on: 'bd', text: '品質確保には長い検証が必須だ', injection: '自動テストで検証を短くする' }] },
        check(part, at, issues) {
            for (const k of ['a', 'b', 'c', 'd', 'd2']) {
                const v = part[k];
                if (v && typeof v === 'object')
                    checkTagLengths(v['tags'], `${at}.${k}.tags`, issues);
            }
            (Array.isArray(part['assumptions']) ? part['assumptions'] : []).forEach((a, i) => checkTagLengths(a?.['tags'], `${at}.assumptions[${i}].tags`, issues));
        },
        build(part) {
            const { a, b, c, d, d2, ...opts } = withoutType(part);
            return builder({ a, b, c, d, d2 }, opts);
        },
    };
}
