import type { FrameStyles, GroupBand } from './types/containers.ts';
/** Validate a `frameStyles` value wholesale (the config file's; node only). Returns it normalised. */
export declare function checkFrameStyles(input: unknown, where: string): FrameStyles;
/** The project's frameStyles with a diagram's own on top, per name (a diagram's style replaces the project's whole). */
export declare function mergeFrameStyles(base: FrameStyles | undefined, own: FrameStyles | undefined): FrameStyles | undefined;
/**
 * Fill one group's frameStyle (group-written > style > group default), in place. The used style is
 * validated here, so every entry (diagram, config, renderBands) is checked alike. The title ink stays
 * unset when neither writes it, so the layout derives it from the resolved tone (accent for accent).
 * Throws for an unknown name, and for a style icon without a title to sit beside.
 */
export declare function resolveGroupFrameStyle(data: GroupBand, styles: FrameStyles | undefined, selective?: boolean): void;
