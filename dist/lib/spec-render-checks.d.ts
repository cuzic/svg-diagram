import type { LocatedMessage } from './spec-result.ts';
import type { RenderChecks } from './svg-lint.ts';
/** Check the emitted SVG before embedding or outlining it (ADR 0023 D4). */
export declare function checkSpecRendering(spec: unknown, svg: string, check: (svg: string) => RenderChecks | null, problems: LocatedMessage[], findings: LocatedMessage[]): void;
