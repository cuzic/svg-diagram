// Shared by the spike scripts: draw a diagram and say what today's checks report.
import type {diagram} from '../../lib/dsl.ts';
import {lintMessages} from '../../lib/spec-result.ts';
import {lintGeometry} from '../../lib/svg-lint.ts';
import {renderInBrowser} from '../../lib/web.ts';
import {realEngine} from '../../test/helpers/text-engine.ts';

export const engine = realEngine();
export async function judge(d: ReturnType<typeof diagram>): Promise<{svg: string; errors: string[]; warnings: string[]}> {
  const r = await renderInBrowser(d, {measure: engine.measure});
  const lint = lintGeometry(r.svg, engine.textBox); // an object with empty lists when nothing is wrong
  const said = lint ? lintMessages(lint) : {errors: [], advisories: []}; // sorted as the spec entry sorts them
  return {svg: r.svg, errors: [...r.verdict.problems, ...said.errors].map(String), warnings: [...r.verdict.warnings.map(w => /\[([a-z-]+)\]/.exec(String(w))?.[1] ?? String(w)), ...said.advisories]};
}
