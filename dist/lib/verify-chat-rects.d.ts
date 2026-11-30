import type { LaidOutChat } from './types/chat.ts';
import type { CheckRect } from './types/verdicts.ts';
/** The overlap check's rectangles of a chat: one per message, holding its blanks (a blank anchor lies inside its bubble). */
export declare function chatRects(band: LaidOutChat): CheckRect[];
