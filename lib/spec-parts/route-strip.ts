// The routeStrip spec part (ADR 0125 D11): the same input as routeStrip(), checked by the same routeStripIssues, so a time or order
// mistake reads the same in a spec as in the DSL (at its place in the spec).
import {routeStripIssues} from '../dsl/route-strip.ts';
import {list, object, oneOf, text} from '../spec-kit.ts';
import type {PartDef} from '../spec-kit.ts';
import {EN_MARK, english, withoutMarks} from './r3-common.ts';

// The part schema language has no `pattern`: check() reads the times, and lib/schema-files.ts adds the pattern for the editor.
// minLength 1 / maxLength 16: a wrong form such as '08:30:00' reaches check() and reads as in the DSL (D3)
const CLOCK_FIELD = (what: string) => ({type: 'string', minLength: 1, maxLength: 16, description: `${what}: 'H:MM' or 'HH:MM', 0:00 to 47:59 (past 24 is the next day: '25:10' is 1:10 the next morning).`}) as const;

export function defineRouteStripPart<Result>(builder: (strips: never, opts: never) => Result): PartDef<Result> {
  return {
    type: 'routeStrip',
    description: "A day's route as one vertical line whose length is proportional to time: a stay (a place with until) is a thick bar, a travel a dotted line with its means and its time worked out from the times ('車 2時間20分'). One to three strips on one scale, side by side when each gets 300px, else stacked. Where the words need more room than the time gives, a thin line that is not time is added under the part drawn to scale, and the note under the figure says so. Use steps when the order matters but not the time, gantt for the spans of several tasks, timeline when an axis and rows are needed.",
    schema: object({
      type: {const: 'routeStrip'},
      strips: list(object({
        title: text('The strip\'s heading ("行き").', 20),
        sub: text('A small word beside the heading ("海沿いの道").', 30),
        leg: text('How the route goes between its places by default ("車", "徒歩").', 10),
        stops: list(object({
          at: CLOCK_FIELD('Arrival'),
          until: CLOCK_FIELD('Departure: written, the place is a stay (a thick bar); left out, the route passes the place (a point)'),
          label: text('The place.', 30),
          note: text('A word under the place ("散歩"); a stay\'s length is written before it.', 30),
          leg: text('How the route goes from here to the next place: overrides the strip\'s leg. Not on the last place.', 10),
          tone: {...oneOf('accent', 'muted', 'danger'), description: "The colour of the stay's bar (default accent). Only on a stay; say what a colour means in the note."},
        }, ['at', 'label']), 12, 2),
      }, ['stops']), 3, 1),
      height: {type: 'number', minimum: 120, maximum: 2000, description: 'The length (px) of the part drawn to scale of the longest strip (default 480 side by side, 360 stacked).'},
      legend: {type: 'boolean', description: 'false: no note under the figure (then say in the text what the thin lines are).'},
    }, ['type', 'strips']),
    example: {type: 'routeStrip', strips: [
      {title: '行き', leg: '車', stops: [{at: '9:10', label: '駅前'}, {at: '11:25', until: '12:05', label: '展望台', note: '散歩'}, {at: '12:35', until: '15:50', label: '植物園', note: '昼食'}, {at: '17:15', label: '宿'}]},
      {title: '帰り', leg: '車', stops: [{at: '9:20', label: '宿'}, {at: '10:05', until: '11:45', label: '湖畔の公園', note: 'ボート'}, {at: '13:10', label: '駅前'}]},
    ]},
    en: {[EN_MARK]: 'en'},
    check(part, at, issues) {
      for (const {path, message} of routeStripIssues({strips: part['strips'], height: part['height'], legend: part['legend']})) issues.push({path: `${at}.${path}`, message});
    },
    build(part) {
      const {strips, ...opts} = withoutMarks(part);
      return builder(strips as never, {...opts, ...(english(part) ? {lang: 'en'} : {})} as never);
    },
  };
}
