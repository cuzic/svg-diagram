import type { ChatBand, LaidOutChat } from '../types/chat.ts';
import type { WidthOf } from '../types/core.ts';
export declare const DEFAULT_SELF = "me";
/** The corner radius of a bubble of this height. */
export declare const bubbleRadius: (h: number) => number;
export declare function layoutChat(band: ChatBand, x: number, y: number, w: number, widthOf: WidthOf): LaidOutChat;
