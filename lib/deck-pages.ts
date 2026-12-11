// The page number of each slide of a deck (ADR 0110 D6, ADR 0111): the one place that says which page slides[i] is, for the item table's page
// column and for `{ref:…}` in text. Every entry of `slides` is one page, a cover, a "here", a map and a question slide included; a deck
// inserts no slides (ADR 0098 D6), so this is the .pptx slide number, the `#n` of `serve`'s URL and the order of `site`.

/** The page of each of `slides`, in order (1 for the first). */
export function slidePages(slides: readonly unknown[]): number[] {
  return slides.map((_, i) => i + 1);
}
