import type { PlainColorKey } from './types/core.ts';
type PaletteTokens = Record<PlainColorKey | 'accent' | 'soft', string>;
/** Euclidean distance between two #rrggbb colours in OKLab. */
export declare function colorDistance(a: string, b: string): number;
export declare function generatePalette({ main, base }: {
    main: string;
    base?: string;
}): {
    light: PaletteTokens;
    dark: PaletteTokens;
};
export {};
