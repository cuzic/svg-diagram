import type { WebMeasurer, WebRender } from '../web.ts';
import type { ChatInput, ChatOpts } from '../types/chat.ts';
import type { CharacterManifest, ComicFinding, Values } from '../types/comic.ts';
import type { Rect } from '../types/core.ts';
export type ChatRender = WebRender & {
    findings: ComicFinding[];
    /** The blanks' rectangles by id, in viewBox coordinates (the same slots of a comic have the same sizes). */
    geometry: {
        bubbles: Record<string, Rect>;
        slots: Record<string, Rect>;
    };
};
export declare function renderChat(sheet: ChatInput, opts: {
    measure: WebMeasurer;
    values?: Values;
    characters?: Record<string, CharacterManifest>;
    self?: ChatOpts['self'];
    width?: ChatOpts['width'];
    fontSize?: ChatOpts['fontSize'];
    separators?: boolean;
    input?: ChatOpts['input'];
    nodeIds?: boolean;
}): Promise<ChatRender>;
