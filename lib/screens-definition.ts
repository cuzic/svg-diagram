import {dialogProblems} from './verify-wireframe-callouts.ts';
import {band} from './band-def.ts';
import type {BandDef, WithBandDef} from './band-def.ts';
import {stateMatrix as buildMatrix} from './dsl/state-matrix.ts';
import {screens as build} from './dsl/wireframe.ts';
import {primRectGeometry, primTextSizes, renderPrims} from './emit-wireframe.ts';
import type {ScreensItemInput, StateRowLoose, ValidateStateRows} from './strict.ts';
import type {LaidOutScreens, PartRow, ScreensBand, ScreensOpts, StateMatrixOpts} from './types/wireframe.ts';
import {frameRects} from './verify-rects.ts';
import type {BandLayoutHandler} from './layout-ctx.ts';
import type {TextRequest} from './types/core.ts';

export function screensDefinition(collect: (data: ScreensBand) => TextRequest[], place: BandLayoutHandler<ScreensBand>, findings?: DefinitionFindings): Definition {
  return {
    type: 'screens',
    offGrid: true,
    internal: true,
    layout: place,
    textSizes: primTextSizes,
    ids: data => data.items.flatMap(item => item.id ? [item.id] : []),
    measure(data, {atoms}) {
      for (const [text, size, weight, font] of collect(data)) atoms(text, size, weight, font);
    },
    emit: (laid, {theme}) => renderPrims(laid, theme),
    locations: {
      // The anchor includes the title above the frame. The frame shares its left, right and bottom edges.
      itemRect(laid, rect) {
        const bottom = rect.y + rect.h;
        const frame = laid.prims.find(p => p.k === 'rect' && p.x === rect.x && p.w === rect.w &&
          p.y >= rect.y && Math.abs(p.y + p.h - bottom) < 1e-6);
        return frame?.k === 'rect' ? primRectGeometry(frame) : undefined;
      },
    },
    verify: {rects: frameRects, findings, check: laid => dialogProblems(laid)},
  };
}

type Definition = BandDef<ScreensBand, LaidOutScreens>;
type DefinitionFindings = NonNullable<Definition['verify']>['findings'];

export function screensBuilder(definition: Definition) {
  return function screens<const Id extends string = never>(items: ScreensItemInput<Id>[], opts?: ScreensOpts): WithBandDef<ReturnType<typeof build<Id>>, LaidOutScreens> {
    const data = build<Id>(items, opts);
    return band<typeof data, LaidOutScreens>(definition, data);
  };
}

export function stateMatrixBuilder(definition: Definition) {
  return function stateMatrix<const C extends string[], const R extends readonly (StateRowLoose | PartRow<never, string>)[]>(
    cols: C, rows: readonly [...R] & ValidateStateRows<C, R>, opts?: Omit<StateMatrixOpts, 'required'> & {required?: C[number][]},
  ): WithBandDef<ScreensBand, LaidOutScreens> {
    return band<ScreensBand, LaidOutScreens>(definition, buildMatrix<C, R>(cols, rows, opts));
  };
}
