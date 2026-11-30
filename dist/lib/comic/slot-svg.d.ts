import type { slotValue } from './slot-values.ts';
import type { ComicLaidSlot } from '../types/comic.ts';
import type { WidthOf } from '../types/core.ts';
export declare function slotSvg(s: ComicLaidSlot, blank: 'prompt' | 'line', node: string, value: ReturnType<typeof slotValue>, widthOf?: WidthOf, font?: number): string;
