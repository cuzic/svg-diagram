// The geoMap spec part (ADR 0126 D12): the same input as geoMap(), checked by the same geoMapIssues, so a swapped latitude or a wrong
// id reads the same in a spec as in the DSL (at its place in the spec). The schema holds the types and the counts only: a range written
// there would stop the spec before check() and lose the located message (D12).
import {geoMapIssues} from '../dsl/geo-map.ts';
import {list, object, oneOf, text} from '../spec-kit.ts';
import type {JsonSchema, PartDef} from '../spec-kit.ts';
import {EN_MARK, english, withoutMarks} from './r3-common.ts';

const POINT: JsonSchema = {type: 'array', items: {type: 'number'}, minItems: 2, maxItems: 3, description: '[longitude, latitude] as in GeoJSON (a third number, the height, is read and dropped).'};
const LINE = (what: string): JsonSchema => ({...list(POINT, 5000), description: what});
const TONES = ['text', 'accent', 'muted', 'danger', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6'] as const;

export function defineGeoMapPart<Result>(builder: (opts: never) => Result): PartDef<Result> {
  return {
    type: 'geoMap',
    description: 'A simple north-up map from latitudes and longitudes: numbered markers with their names beside them (or in a list under the map when there is no room), the order of visits as dotted lines (a road given as points is drawn as a solid line), outlines you pass, a distance scale and a north mark. Places are named fields (lat, lon); outlines and path are [longitude, latitude] arrays as in GeoJSON. No map data is shipped and nothing is fetched: bring your own outlines and name their source in source. outlines are optional; written by hand through MCP, leave them out or keep them to a few dozen points (thousands of coordinates in a tool call are slow and error-prone). Use steps when only the order matters, routeStrip for how long each stay and travel takes, plane for a chart with axes.',
    schema: object({
      type: {const: 'geoMap'},
      places: list(object({
        id: text('What a route\'s through names this place by.', 40),
        lat: {type: 'number', description: 'Latitude in degrees, north positive (−85 to 85).'},
        lon: {type: 'number', description: 'Longitude in degrees, east positive (−180 to 180).'},
        label: text('The place\'s name ("駅前").', 20),
        tone: {...oneOf('accent', 'muted', 'danger'), description: 'The marker\'s colour (default: the text colour).'},
      }, ['lat', 'lon', 'label']), 30, 1),
      routes: list(object({
        through: {...list({type: 'string', minLength: 1, maxLength: 40}, 30), description: 'The ids of the places visited, in order (two or more; the same id may come back, not twice in a row).'},
        path: LINE('The road\'s shape, 2 to 5000 points: drawn as a solid line instead of the dotted order of visits.'),
        label: text('The route\'s name in the legend ("行き").', 20),
        tone: {...oneOf(...TONES), description: 'The line\'s colour (default text, accent, muted for the first, second and third route).'},
      }, ['through']), 3),
      outlines: {...list(LINE('One outline: 2 to 5000 points.'), 200), description: 'Coastlines, rivers, borders: lines, not filled. From GeoJSON, take the coordinates of each LineString (a Polygon\'s rings, a Multi*\'s parts).'},
      bounds: object({west: {type: 'number'}, south: {type: 'number'}, east: {type: 'number'}, north: {type: 'number'}}, ['west', 'south', 'east', 'north'],
        'The range that must be shown, in degrees (west > east crosses the date line, as a GeoJSON bbox). Default: the places\' range.'),
      units: {...oneOf('km', 'mi', 'both'), description: 'The scale bar\'s units (default km).'},
      labels: {...oneOf('auto', 'list'), description: 'list: every name in the list under the map instead of beside its marker (many places, a narrow figure).'},
      height: {type: 'number', description: 'The map frame\'s height in px (120 to 2000). Default from the range\'s shape.'},
      legend: {type: 'boolean', description: 'false: no legend and no note under the map (then say in the text that the dotted lines are not roads).'},
      source: text('Where the outlines and roads come from, written under the map as is (OpenStreetMap data needs it).', 80),
    }, ['type', 'places']),
    example: {type: 'geoMap',
      places: [
        {id: 'a', lat: 35.10, lon: 138.20, label: '駅前'},
        {id: 'b', lat: 35.32, lon: 138.31, label: '展望台'},
        {id: 'p', lat: 35.24, lon: 138.02, label: '湖畔の公園'},
        {id: 'c', lat: 35.45, lon: 138.12, label: '宿', tone: 'accent'}],
      routes: [{through: ['a', 'b', 'c'], label: '行き'}, {through: ['c', 'p', 'a'], label: '帰り'}],
      outlines: [[[137.95, 35.12], [138.08, 35.16], [138.22, 35.11], [138.40, 35.15]]],
      source: '輪郭: 例のための架空の線'},
    en: {[EN_MARK]: 'en'},
    check(part, at, issues) {
      for (const {path, message} of geoMapIssues(withoutMarks(part))) issues.push({path: `${at}.${path}`, message});
    },
    build(part) {
      return builder({...withoutMarks(part), ...(english(part) ? {lang: 'en'} : {})} as never);
    },
  };
}
