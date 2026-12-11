import {AMOUNT, CHART_TONE, items, list, object, text, withoutType} from '../spec-kit.ts';
import {UNIT, BAR_TONE, DIR, uniqueLabels} from './r1-common.ts';
import type {PartDef} from '../spec-kit.ts';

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
        tone: {...BAR_TONE, description: 'A colour to single the bar out (danger is red).'},
      }, ['label']), 30, 1),
      unit: UNIT,
      dir: DIR('the bars'),
      lines: {...list(object({at: {...AMOUNT, description: 'The value the line is drawn at.'}, label: text('The name of the line, such as 目標.', 20), tone: CHART_TONE, dashed: {type: 'boolean', description: 'Default true.'}}, ['at']), 4), description: 'Reference lines at a value: horizontal across columns (dir v), vertical across rows (dir h).'},
      grid: {type: 'boolean', description: 'true: lines across the plot at each tick.'},
      decimals: {type: 'integer', minimum: 0, maximum: 3, description: 'Decimals of the value labels (default: whole numbers as given, others to 3 significant digits).'},
    }, ['type', 'data']),
    example: {type: 'bars', dir: 'v', unit: '件', data: [{label: '4月', value: 120}, {label: '5月', value: 150}, {label: '6月', value: 95, tone: 'danger'}], lines: [{at: 110, label: '目標'}]},
    check(part, at, issues) {
      const data = items(part, 'data');
      uniqueLabels(data, `${at}.data`, 'bar', issues);
      data.forEach((d, i) => { if (d['value'] === undefined && d['runs'] === undefined) issues.push({path: `${at}.data[${i}]`, message: 'needs value, or runs (repeated measurements)'}); });
      const values = data.flatMap(d => [d['value'] as number | undefined, ...(d['runs'] as number[] | undefined ?? [])]).filter((v): v is number => typeof v === 'number');
      if (values.length && values.every(v => v === 0)) issues.push({path: `${at}.data`, message: 'every value is 0: there is nothing to draw'});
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
