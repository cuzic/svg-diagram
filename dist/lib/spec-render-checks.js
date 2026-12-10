import { autoSides, DARK_NOTE, isAuto, mergeSides } from './appearance-auto.js';
import { lintMessages, locateMessage } from './spec-result.js';
/** Check the emitted SVG before embedding or outlining it (ADR 0023 D4). */
export function checkSpecRendering(spec, svg, check, problems, findings) {
    const read = (source) => {
        const checks = check(source);
        return checks ? lintMessages(checks) : { errors: [], advisories: [] };
    };
    const sides = isAuto(svg) ? autoSides(svg, svg.indexOf('<style>')) : null;
    const light = read(sides?.light ?? svg);
    const dark = sides && read(sides.dark);
    for (const [key, target, severity] of [['errors', problems, 'problem'], ['advisories', findings, 'warn']]) {
        const messages = dark ? mergeSides(light[key], dark[key], message => message, message => `${message} (${DARK_NOTE})`) : light[key];
        for (const message of messages)
            target.push({ path: locateMessage(spec, message), message, severity, rule: 'render-check' });
    }
}
