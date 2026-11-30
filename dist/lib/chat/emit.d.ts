import type { ValueTable } from '../comic/slot-values.ts';
import type { ChatLaidBubble, LaidOutChat } from '../types/chat.ts';
import type { WidthOf } from '../types/core.ts';
/** A bubble's outline: a rounded rectangle, with a small tail on the outer side of its top corner when it opens a run. */
export declare function bubblePath(b: Pick<ChatLaidBubble, 'x' | 'y' | 'w' | 'h' | 'tail'>): string;
export declare function renderChatBand(b: LaidOutChat, values?: ValueTable, widthOf?: WidthOf): string;
