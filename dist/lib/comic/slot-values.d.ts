import type { ComicDialogue, ComicFinding, ComicLaidSlot, ComicWorksheet, LaidOutComic, Values } from '../types/comic.ts';
import type { FontWeight, MeasureRequest, WidthOf } from '../types/core.ts';
export type ValueTable = Readonly<Partial<Values>>;
export declare function slotValue(slot: ComicLaidSlot, values: ValueTable): {
    text: string;
    weight: FontWeight;
} | undefined;
export declare function slotFontSize(slot: ComicLaidSlot, value: {
    text: string;
    weight: FontWeight;
}, widthOf?: WidthOf, font?: number): number;
/** Both sizes are requested up front so rendering and verification can be synchronous. */
export declare function valueAtoms(laid: {
    fontSize?: number;
    bubbles: readonly {
        slots: readonly ComicLaidSlot[];
    }[];
}, values: ValueTable): Iterable<Required<MeasureRequest>>;
export declare function valueFindings(sheet: ComicWorksheet, laid: LaidOutComic, values: ValueTable, widthOf?: WidthOf): ComicFinding[];
/** The value checks over any list of dialogue (chat() has no panels) and the laid-out bubbles that hold the blanks. */
export declare function dialogueValueFindings(dialogue: readonly ComicDialogue[], laid: {
    bubbles: readonly {
        slots: readonly ComicLaidSlot[];
    }[];
}, values: ValueTable, widthOf?: WidthOf): ComicFinding[];
