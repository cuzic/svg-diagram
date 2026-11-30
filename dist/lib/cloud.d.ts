import { measureNode } from './tree.ts';
import type { FontFamily, Roles, WidthOf, WrapEnv, WrapMode } from './types/core.ts';
import type { CloudBand, LaidOutCloud } from './types/diagrams.ts';
export declare function cloudTexts(band: CloudBand, roles: Roles): [string, number, number, FontFamily][];
/** A box text wrapped to the column `maxW` itself: no widening for the longest unit, a word that does not fit breaks per grapheme. A line may still run one character past the edge (kinsoku, an opening bracket pulled down), as everywhere. The width of a line is what the wrapper packed (a piece of a cut word was never measured as such, a whole word keeps its shaped width). */
export declare function measureHardWidth(text: string, maxW: number, widthOf: WidthOf, roles: Roles, mode: WrapMode): ReturnType<typeof measureNode>;
export declare function layoutCloudBand(band: CloudBand, x: number, y: number, w: number, widthOf: WidthOf, roles: Roles, env: WrapEnv): LaidOutCloud;
