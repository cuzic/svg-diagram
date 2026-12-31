import type {Declares} from '../strict.ts';
import type {BlockArrowBand, BlockArrowOpts} from '../types/containers.ts';
import {EMPHASIS_TONES, assertOneOf, revealOf} from './shared.ts';

/** The narrowest arrow a width may ask for (ADR 0150 D1). */
const BLOCK_ARROW_MIN = 48;

/**
 * A wide notched arrow pointing down, written between two tiers of a stack (the diagram's own bands, or a group's children):
 * `[box({title: '段 1', tone: 'c1'}), blockArrow({tone: 'c1'}), box({title: '段 2', tone: 'c2'})]`. Filled with the tone's frame
 * colour (ADR 0150). Not in a row, a grid or an area.
 */
export function blockArrow<const Id extends string = never>(opts?: BlockArrowOpts & {id?: Id}): BlockArrowBand & Declares<Id>;
export function blockArrow(opts: BlockArrowOpts = {}): BlockArrowBand {
  assertOneOf(opts.tone, EMPHASIS_TONES, 'blockArrow({tone})');
  const {width} = opts;
  if (width !== undefined && !(Number.isInteger(width) && width % 4 === 0 && width >= BLOCK_ARROW_MIN)) {
    throw new Error(`blockArrow(): width は 4 の倍数で ${BLOCK_ARROW_MIN} 以上の数で書く(${JSON.stringify(width)} が書かれた)`);
  }
  return {type: 'blockArrow', ...opts.tone === undefined ? {} : {tone: opts.tone}, ...width === undefined ? {} : {width},
    ...opts.id === undefined ? {} : {id: opts.id}, ...revealOf(opts)};
}
