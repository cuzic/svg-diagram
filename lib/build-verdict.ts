import type {RenderResult} from './types/verdicts.ts';

/** Check the render result before writing SVG or reusing its layout for a missing map. */
export function assertBuildOutput({verdict, laidOut, xml}: Pick<RenderResult, 'verdict' | 'laidOut' | 'xml'>, outPath: string): void {
  if (!verdict.ok) {
    const err = new Error(`build(${outPath}): layout verification failed before any SVG was written:\n  ${reasonLines(verdict.problems).join('\n  ')}`);
    const issues = verdict.issues ?? verdict.problems.map(message => ({message}));
    Object.defineProperties(err, {issues: {value: issues}, laidOut: {value: laidOut}});
    throw err;
  }
  if (xml.length) {
    const err = new Error(`build(${outPath}): the emitted SVG is not well-formed XML (an <img> would fail to load it):\n  ${xml.join('\n  ')}`);
    Object.defineProperty(err, 'laidOut', {value: laidOut});
    throw err;
  }
}

/** The reason a failed check gives when it left no message (a tool bug): still a line the user can act on. */
export const UNNAMED_PROBLEM = '検査が理由を残さずに失敗した（ツールの不具合）。SVG_DIAGRAM_DEBUG=1 を付けて再実行し、図のソースと出力を報告する';

/** A failed verification always prints at least one reason: blank messages are dropped, and a list left empty says so instead of printing nothing. */
export function reasonLines(problems: readonly unknown[]): string[] {
  const lines = problems.filter((p): p is string => typeof p === 'string' && p.trim() !== '');
  return lines.length ? lines : [UNNAMED_PROBLEM];
}
