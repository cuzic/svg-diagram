import type { TemplatePart } from './template.ts';
import type { ComicDialogue, ComicRule, ComicSlotDef } from '../types/comic.ts';
export interface SlotInfo {
    max: number;
    def: ComicSlotDef | undefined;
}
export declare const slotMax: (def: ComicSlotDef | undefined) => number | undefined;
/** A blank's definition and the full-width characters it reserves (4 when it has no definition). */
export declare function slotInfo(dlg: ComicDialogue, sid: string): SlotInfo;
/** Reports the mistakes of a line's blanks through `add`; `seen` is every blank id so far in the worksheet, `panelSlots` (comic only) the blanks of the panel. */
export declare function checkDialogueSlots(dlg: ComicDialogue, id: string, parts: readonly TemplatePart[], seen: Set<string>, add: (rule: ComicRule, where: string, message: string) => void, panelSlots?: Set<string>): void;
