import {PRESETS} from './preset.ts';
import {SLIDE_CANVAS} from './tokens.ts';
import {CANVAS_LIMITS, FIGURE_ACCEPT_MAX, MAX_SPEC_PARTS, SPEC_VERSION, SPEC_WIDTH, acceptField, list, object, oneOf, text} from './spec-kit.ts';
import type {JsonSchema, PartDef} from './spec-kit.ts';

/** The width a figure without a canvas is drawn at: a document's text column (diagram() in lib/dsl/diagram.ts). */
const DOC_WIDTH = 940;

/** The document schema with the available parts and notation options of its renderer. */
export function schemaForParts(parts: readonly PartDef[], autoLegend = true): JsonSchema {
  return object({
    version: {const: SPEC_VERSION, description: 'Always 1.'},
    lang: {...oneOf('ja', 'en'), description: "Language of generated text (legends, headings like 'Today'): ja (default) or en. Match it in your own text."},
    title: text('The accessible name of the figure. Drawn above it only with showTitle.', 120),
    showTitle: {type: 'boolean', description: 'true: draw the title above the figure.'},
    desc: text('A one-sentence description for screen readers.', 400),
    sourceLine: text('Where the content comes from, printed under the figure.', 120),
    theme: {...oneOf('blue', 'teal', 'amber'), description: 'Default blue.'},
    appearance: {...oneOf('light', 'dark', 'auto'), description: "'auto' follows the color scheme."},
    density: oneOf('normal', 'compact'),
    width: {type: 'integer', minimum: SPEC_WIDTH.min, maximum: SPEC_WIDTH.max, description: `Layout width in px (${SPEC_WIDTH.min} to ${SPEC_WIDTH.max}, default ${SPEC_WIDTH.max}): narrower widths (e.g. a slide column) wrap box and table text instead of shrinking the figure later. Text sizes stay the same.`},
    textScale: {type: 'number', minimum: 1, maximum: 1.5, description: 'The text scale of a document figure (1 to 1.5, default 1): the text, icons and marks grow; the width, margins, gaps and lines do not. Not with canvas.'},
    preset: {enum: [...Object.keys(PRESETS), false], description: "Defaults by name: 'ebook' = width 640 and textScale 1.25 (width or textScale written here win; no effect with canvas). false: as today."},
    pad: object({
      x: {type: 'integer', minimum: 0, maximum: 40, description: 'The margin left and right of the figure in px (default 20). 0 lines the figure up with the text beside it (a frame line keeps 4px).'},
      y: {type: 'integer', minimum: 0, maximum: 40, description: 'The margin above and below the figure in px (default 20). Keep it for a box with a tag, which runs above the box.'},
    }, [], 'The margins around the figure. On a canvas they grow with minText, like the text.'),
    legend: autoLegend ? {enum: ['auto', false], description: "'auto' lists the notation used; false shows no legend."} : {enum: [false], description: 'No automatic legend.'},
    canvas: object({
      width: {type: 'integer', minimum: CANVAS_LIMITS.width[0], maximum: CANVAS_LIMITS.width[1], description: `The width of the canvas in px (default ${SLIDE_CANVAS.width}).`},
      height: {type: 'integer', minimum: CANVAS_LIMITS.height[0], maximum: CANVAS_LIMITS.height[1], description: `The height of the canvas in px (default ${SLIDE_CANVAS.height}). With fit 'content', the most it may be.`},
      minText: {type: 'number', minimum: CANVAS_LIMITS.minText[0], maximum: CANVAS_LIMITS.minText[1], description: `The smallest text in px (default ${SLIDE_CANVAS.minText}). Every text, box and gap grows by minText / 14.`},
      fit: {...oneOf('content'), description: "'content': the canvas is as tall as what it holds, up to height. Left out: always height tall."},
    }, [], `A figure for a slide or a screen, shown at its own size (1920x1080 for a full HD slide), instead of a figure for a document (${DOC_WIDTH}px wide, shown in a text column). Text and boxes grow with minText, so a large canvas holds more only when minText stays small.`),
    accept: acceptField('Findings kept on purpose: rule id → why. They stay, as information with the reason.', FIGURE_ACCEPT_MAX),
    parts: list({oneOf: parts.map(p => p.schema)}, MAX_SPEC_PARTS, 1),
  }, ['version', 'title', 'parts']);
}
