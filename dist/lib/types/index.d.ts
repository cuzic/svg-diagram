export * from './core.ts';
export * from './text-bands.ts';
export * from './containers.ts';
export * from './figures.ts';
export * from './people-dots.ts';
export * from './math.ts';
export * from './bars.ts';
export * from './timeline.ts';
export * from './diagrams.ts';
export * from './comic.ts';
export * from './chat.ts';
export * from './image.ts';
export * from './sequence-table-swimlane.ts';
export * from './wireframe.ts';
export * from './wireframe-nodes.ts';
export * from './verdicts.ts';
export * from './project.ts';
export * from './inventory.ts';
import type { ChartBand, LaidOutChart } from '../charts.ts';
import type { FlowShapeBand, LaidOutFlowShape } from '../flow-shapes.ts';
import type { LaidOutWordArt, WordArtBand } from '../wordart.ts';
import type { LaidOutQuadrant, QuadrantBand } from '../quadrant.ts';
import type { BarsBand, LaidOutBars } from './bars.ts';
import type { AreasBand, ConnectBand, GridBand, GroupBand, GroupRowBand, LaidOutConnect, LaidOutGrid, LaidOutGroup, LaidOutLegend, LaidOutRaw, LaidOutRow, LegendBand, RawBand, RowBand, SpacerBand, StatusBand, LaidOutStatus } from './containers.ts';
import type { DiagramData, Dimmed, Roles } from './core.ts';
import type { ComicBand, LaidOutComic } from './comic.ts';
import type { ChatBand, LaidOutChat } from './chat.ts';
import type { BowtieBand, LaidOutBowtie, BpmnBand, FtaBand, LaidOutFta, CauseBand, ClassesBand, CloudBand, LaidOutBpmn, LaidOutCause, LaidOutClasses, LaidOutCloud, LaidOutStates, LaidOutTree, StatesBand, TreeBand } from './diagrams.ts';
import type { CurveBand, LaidOutCurve, LaidOutPlane, LaidOutPyramid, PlaneBand, PyramidBand } from './figures.ts';
import type { ImageBand, LaidOutImage } from './image.ts';
import type { ContentInventory } from './inventory.ts';
import type { LaidOutMath, MathBand } from './math.ts';
import type { DotsBand, LaidOutDots, LaidOutPeople, PeopleBand } from './people-dots.ts';
import type { LaidOutSequence, LaidOutSwimlane, LaidOutTable, SequenceBand, SwimlaneBand, TableBand } from './sequence-table-swimlane.ts';
import type { BannerBand, BoxBand, CaptionBand, LaidOutBanner, LaidOutBox, LaidOutCaption } from './text-bands.ts';
import type { GanttBand, LaidOutGantt, LaidOutTimeline, NumericTimelineBand, TimelineBand } from './timeline.ts';
import type { LaidOutScreens, LaidOutWireframe, ScreensBand, WireframeBand } from './wireframe.ts';
/** Every band the DSL constructors return. */
export type Band = ChartBand | CaptionBand | BoxBand | BannerBand | GroupBand | LegendBand | SpacerBand | RawBand | StatusBand | RowBand | GroupRowBand | GridBand | AreasBand | ConnectBand | PyramidBand | CurveBand | PlaneBand | BarsBand | PeopleBand | DotsBand | MathBand | TimelineBand | NumericTimelineBand | TreeBand | StatesBand | CauseBand | CloudBand | GanttBand | ClassesBand | BpmnBand | FtaBand | BowtieBand | ComicBand | ChatBand | ImageBand | QuadrantBand | FlowShapeBand | WordArtBand | SequenceBand | TableBand | SwimlaneBand | WireframeBand | ScreensBand;
export type LaidOutBand = (LaidOutChart | LaidOutCaption | LaidOutBox | LaidOutBanner | LaidOutGroup | LaidOutLegend | LaidOutRow | LaidOutGrid | LaidOutRaw | LaidOutStatus | LaidOutPyramid | LaidOutCurve | LaidOutPlane | LaidOutBars | LaidOutImage | LaidOutPeople | LaidOutDots | LaidOutMath | LaidOutQuadrant | LaidOutFlowShape | LaidOutWordArt | LaidOutTimeline | LaidOutTree | LaidOutStates | LaidOutCause | LaidOutCloud | LaidOutGantt | LaidOutClasses | LaidOutBpmn | LaidOutFta | LaidOutBowtie | LaidOutComic | LaidOutChat | LaidOutSwimlane | LaidOutSequence | LaidOutTable | LaidOutWireframe | LaidOutScreens) & Dimmed;
/** layoutDiagram() output: the diagram data plus everything layout computed. */
export interface LaidOutDiagram extends DiagramData {
    laidOut: LaidOutBand[];
    inventory: ContentInventory;
    /** wrap: 'bunsetsu-soft' did not fit the figure, so it was laid out as 'phrase' (the rule wrap-fell-back says so). */
    wrapFellBack?: true;
    canvasHeight: number;
    /** The height the bands need, before diagram({canvas}) pads the canvas up to its fixed height. */
    contentHeight?: number;
    /** @internal A line-scale retry rescued a figure that would exceed the caller's hard height limit. */
    heightFit?: true;
    connects: LaidOutConnect[];
    /** Set by build() when fill: true scaled the fonts. */
    fontScale?: number;
    /** The font sizes the layout was made with; emit reads them from here, so a drawing always agrees with its layout. */
    roles: Roles;
}
