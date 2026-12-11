// A layout that does not fit the width it was given (ADR 0096 D4: a steps() row too narrow for its approval chips). A slide that searches
// for the largest font scale (lib/slide-fill.ts) takes it as "too big at this scale" and tries a smaller one, as for a math part.
export class TooWideError extends Error {}
