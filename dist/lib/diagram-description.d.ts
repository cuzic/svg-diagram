import type { BarsBand } from './types/bars.ts';
import type { Band } from './types/index.ts';
import type { SequenceBand, SwimlaneAutoBand, SwimlaneBand, SwimlaneTimedBand, TableBand } from './types/sequence-table-swimlane.ts';
export declare const oneLine: (t: unknown) => string;
/** Values are on neither a label nor a scale: the figure alone cannot be read for them. */
export declare const barsValuesHidden: (band: BarsBand) => boolean;
/** Screen-reader values for bars without either value labels or a scale. */
export declare function hiddenBarsDescription(b: BarsBand, stage?: number): string;
export type BandDescription = readonly [section: 'structure' | 'box' | 'image' | 'math' | 'values' | 'chart', text: string];
export declare const describeTable: (band: TableBand) => string;
export declare const describeSequence: (band: SequenceBand) => string;
export declare function describeSwimlane(band: SwimlaneTimedBand, stage?: number): string;
/** A `cols: 'auto'` figure: its lanes and the non-empty labels of its nodes. */
export declare function describeSwimlaneAuto(band: SwimlaneAutoBand): string;
/** A swimlane figure's description, or undefined for one built through the deprecated `bpmn()` alias (it stays byte-identical to a bpmn figure, which has none). */
export declare function describeSwimlaneFigure(band: SwimlaneBand, stage?: number): string | undefined;
/** Group accessible descriptions in reading order, using box titles as a fallback. */
export declare function joinBandDescriptions(parts: Iterable<BandDescription>): string;
/** The complete renderer uses the original band model. */
export declare function describeBands(all: Band[], stage?: number): string;
