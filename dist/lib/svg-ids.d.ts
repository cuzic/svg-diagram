/** The prefix a source gets: one source `p`, several `p-<basename>`; both are made safe to sit in an id. */
export declare function idPrefixFor(prefix: string, basename: string | null): string;
/**
 * `<prefix>-<id>` for every id in the tags of `markup` (and every reference to it in an attribute): the SVG form of a figure, whose `<style>`
 * has no id in it. Text content is not touched (a label that reads `url(#x)` stays as written).
 */
export declare function prefixTagIds(markup: string, prefix: string, rootId?: string): string;
/**
 * The same for a figure that may have a `<style>` (the HTML form): the `#id` selectors and `url(#id)` of the style follow too.
 * `rootId`, when it is an id of the markup, becomes `prefix` itself instead (the HTML figure's root is named by a content hash).
 */
export declare function prefixSvgIds(markup: string, prefix: string, opts?: {
    rootId?: string;
}): string;
/** Options for a figure that is pasted into a page as inline markup (ADR 0012 D2 as an option of the render functions). */
export interface EmbedOptions {
    /** Every id of the figure, and every reference to it, becomes `<idPrefix>-<id>` (a trailing `-` of the prefix is not doubled; letters, digits, `_` and `-` only). `'auto'` is `sd` and a hash of the figure's text, as `build --id-prefix auto` is. */
    idPrefix?: string;
    /** Inline output: no `width` / `height` on the root `<svg>`, only the viewBox, so CSS sizes the figure. */
    inline?: boolean;
}
/** The prefix `idPrefix: 'auto'` / `--id-prefix auto` gives a figure: `sd` and a hash of its text. */
export declare const autoIdPrefix: (text: string) => string;
/** Why `prefix` cannot be an id prefix, or null when it can ('auto' is fine: it is resolved per figure). */
export declare function idPrefixProblem(prefix: string): string | null;
/** The prefix as `prefixSvgIds` takes it: `fig1` and `fig1-` are the same prefix. Throws for a text that cannot start an id. */
export declare function normalizeIdPrefix(prefix: string): string;
/** `<svg>` text with `opts` applied: the id prefix first, then the inline form. No option: the text as it is. */
export declare function prepareForEmbedding(svg: string, opts: EmbedOptions): string;
/** The HTML form of a figure: its ids get the prefix, and its root (named by a content hash) is named by the prefix itself, as `build --id-prefix` does. */
export declare function prepareHtmlForEmbedding(html: string, opts: EmbedOptions): string;
