import {autoSides, DARK_NOTE, isAuto, mergeSides} from './appearance-auto.ts';
import {lintMessages, locateMessage} from './spec-result.ts';
import type {LocatedMessage} from './spec-result.ts';
import type {RenderChecks} from './svg-lint.ts';

/** Check the emitted SVG before embedding or outlining it (ADR 0023 D4). */
export function checkSpecRendering(spec: unknown, svg: string, check: (svg: string) => RenderChecks | null, problems: LocatedMessage[], findings: LocatedMessage[]): void {
  const read = (source: string) => {
    const checks = check(source);
    return checks ? lintMessages(checks) : {errors: [], advisories: []};
  };
  const sides = isAuto(svg) ? autoSides(svg, svg.indexOf('<style>')) : null;
  const light = read(sides?.light ?? svg);
  const dark = sides && read(sides.dark);
  for (const [key, target, severity] of [['errors', problems, 'problem'], ['advisories', findings, 'warn']] as const) {
    const messages = dark ? mergeSides(light[key], dark[key], message => message, message => `${message} (${DARK_NOTE})`) : light[key];
    for (const message of messages) target.push({path: locateMessage(spec, message), message, severity, rule: 'render-check'});
  }
}
