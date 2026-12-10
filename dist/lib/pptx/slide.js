import { diagramDesc, diagramTitle } from '../diagram-summary.js';
import { groupSpan } from './group-span.js';
import { swimlaneSpan } from './swimlane-span.js';
import { bandXml } from './bands.js';
import { bandPicture } from './image-band.js';
import { svgShapesXml } from './svg-shapes.js';
import { planSlideWith } from './slide-core.js';
export { fontsOf } from './slide-core.js';
export function planSlide(ld, fonts) {
    const title = ld.medium === 'doc' ? diagramTitle(ld) : '';
    return planSlideWith(ld, fonts, bandXml, { title, desc: title ? diagramDesc(ld) : '', spans: { group: groupSpan, swimlane: swimlaneSpan },
        overlay: { picture: (band, index) => bandPicture(ld, band, index), shapes: svgShapesXml } });
}
