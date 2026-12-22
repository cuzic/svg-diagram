import {defineGeoMapPart} from '../geo-map.ts';
import {geoMap} from '../../bands/geo-map.ts';

export const geoMapPart = /* @__PURE__ */ defineGeoMapPart<ReturnType<typeof geoMap>>(geoMap);
