import {AMOUNT, CHART_TONE, id, items, list, object, oneOf, text, withoutType} from '../spec-kit.ts';
import {COLOUR_TONES} from '../tokens.ts';
import {checkOwnersAcross} from '../spec-owners.ts';
import {UNIT, BAR_TONE, DIR, uniqueLabels} from './r1-common.ts';
import type {Json, PartDef, SpecIssue} from '../spec-kit.ts';

export function defineBarsPart<Result>(builder: (data: never, opts: never) => Result): PartDef<Result> {
  return {
    type: 'bars',
    description: 'A bar chart: one bar per label, such as sales by month or votes by option. Values are 0 or more. dir v (columns) suits a few short labels or a time order; h (rows, the default) suits long labels or a ranking. Reference lines (a target, an average) work with both: horizontal across columns (dir v), vertical across rows (dir h).',
    schema: object({
      type: {const: 'bars'},
      data: list(object({
        label: text('What the bar is.', 30),
        value: {...AMOUNT, description: 'The value, 0 or more. With runs, where the bar stands (default: the median of the runs).'},
        runs: {...list({...AMOUNT, description: 'One run, 0 or more.'}, 20, 2), description: 'The same thing measured again and again (2 to 20 values): the bar stands at their median, a line runs from the least to the greatest, a dot per run. Then value may be left out.'},
        tone: {...BAR_TONE, description: 'A colour to single the bar out (danger is red; c1 to c6 are colours with no meaning). Not with group.'},
        group: id('The group (an id of `groups`) the bar belongs to: drawn in the group\'s tone. Not with tone.'),
      }, ['label']), 30, 1),
      groups: {...list(object({id: id('The group\'s id, for a bar\'s `group` (no \':\').'), label: text('What the legend says for this group, such as "クラウド型".', 16), tone: oneOf(...COLOUR_TONES)}, ['id', 'label', 'tone']), 6, 1), description: 'Groups of bars (1 to 6, each its own tone c1 to c6): bars with `group` take the group\'s tone, and legend: \'auto\' lists each group a bar uses under its label.'},
      unit: UNIT,
      dir: DIR('the bars'),
      lines: {...list(object({at: {...AMOUNT, description: 'The value the line is drawn at.'}, label: text('The name of the line, such as 目標.', 20), tone: CHART_TONE, dashed: {type: 'boolean', description: 'Default true.'}}, ['at']), 4), description: 'Reference lines at a value: horizontal across columns (dir v), vertical across rows (dir h).'},
      grid: {type: 'boolean', description: 'true: lines across the plot at each tick.'},
      decimals: {type: 'integer', minimum: 0, maximum: 3, description: 'Decimals of the value labels (default: whole numbers as given, others to 3 significant digits).'},
    }, ['type', 'data']),
    example: {type: 'bars', dir: 'v', unit: '件', data: [{label: '4月', value: 120}, {label: '5月', value: 150}, {label: '6月', value: 95, tone: 'danger'}], lines: [{at: 110, label: '目標'}]},
    acrossParts: checkOwnersAcross,
    check(part, at, issues) {
      const data = items(part, 'data');
      uniqueLabels(data, `${at}.data`, 'bar', issues);
      data.forEach((d, i) => { if (d['value'] === undefined && d['runs'] === undefined) issues.push({path: `${at}.data[${i}]`, message: 'needs value, or runs (repeated measurements)'}); });
      const values = data.flatMap(d => [d['value'] as number | undefined, ...(d['runs'] as number[] | undefined ?? [])]).filter((v): v is number => typeof v === 'number');
      if (values.length && values.every(v => v === 0)) issues.push({path: `${at}.data`, message: 'every value is 0: there is nothing to draw'});
      checkBarGroups(part, at, issues);
      const lines = items(part, 'lines');
      const max = Math.max(0, ...values);
      lines.forEach((l, i) => { if ((l['at'] as number) > max) issues.push({path: `${at}.lines[${i}].at`, message: `is ${String(l['at'])}, above the tallest bar (${max}): the axis ends there`}); });
    },
    build(part) {
      const {data, decimals, ...opts} = withoutType(part);
      return builder(data as never, {...opts, ...(decimals === undefined ? {} : {valueFormat: decimals})} as never);
    },
  };
}

/** The checks the schema cannot make on bars' `groups` (ADR 0113): distinct ids and tones, each `group` names one, and no bar has both group and tone. */
function checkBarGroups(part: Json, at: string, issues: SpecIssue[]): void {
  const ids = new Set<string>(), tones = new Map<string, string>();
  items(part, 'groups').forEach((g, i) => {
    const gid = g['id'], tone = g['tone'];
    if (typeof gid === 'string') {
      if (ids.has(gid)) issues.push({path: `${at}.groups[${i}].id`, message: `"${gid}" is listed twice`});
      if (gid.includes(':')) issues.push({path: `${at}.groups[${i}].id`, message: `"${gid}" must not contain ':'`});
      ids.add(gid);
    }
    if (typeof tone === 'string') {
      const twin = tones.get(tone);
      if (twin !== undefined) issues.push({path: `${at}.groups[${i}].tone`, message: `is ${tone}, which group "${twin}" has too: give each group a colour of its own`});
      else tones.set(tone, String(gid));
    }
  });
  items(part, 'data').forEach((d, i) => {
    const g = d['group'];
    if (typeof g !== 'string') return;
    if (!ids.has(g)) issues.push({path: `${at}.data[${i}].group`, message: ids.size ? `"${g}" is not a group (groups: ${[...ids].join(', ')})` : `"${g}" names a group, but the part has no groups`});
    if (d['tone'] !== undefined) issues.push({path: `${at}.data[${i}]`, message: 'has group and tone: the group gives the colour (write one)'});
  });
  items(part, 'data').forEach((d, i) => {
    const owner = d['group'] === undefined && typeof d['tone'] === 'string' ? tones.get(d['tone']) : undefined;
    if (owner !== undefined) issues.push({path: `${at}.data[${i}].tone`, message: `is ${String(d['tone'])}, the tone of group "${owner}", but the bar is not in it: the legend would put it in the group (give it group "${owner}", or another tone)`});
  });
}
