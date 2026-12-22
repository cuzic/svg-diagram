import {defineRouteStripPart} from '../route-strip.ts';
import {routeStrip} from '../../bands/route-strip.ts';

export const routeStripPart = /* @__PURE__ */ defineRouteStripPart<ReturnType<typeof routeStrip>>(routeStrip);
