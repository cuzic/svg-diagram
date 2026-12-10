import {partCatalog, validateSpec, MAX_TOTAL_TEXT} from '../../lib/spec.ts';
import type {Example} from './measure.ts';

type Json = string | number | boolean | null | Json[] | {[key: string]: Json};
type ObjectValue = {[key: string]: Json};
interface Shape {
  type?: string;
  maxItems?: number;
  maxLength?: number;
  enum?: unknown[];
  const?: unknown;
  oneOf?: Shape[];
  properties?: Record<string, Shape>;
  items?: Shape;
  pattern?: string;
}

const project = {keepWords: true, wrap: 'bunsetsu-soft', autoCauseWidth: true} as const;
const alphabet = 'あいうえおかきくけこ売上在庫納期品質顧客対応工程管理人員設備遅延不足増加低下確認計画変更';
const reference = new Set(['id', 'from', 'to', 'lane', 'at', 'start', 'end', 'today', 'initial', 'problem', 'predecessors', 'sets', 'assignments']);
const settings = {version: 1, title: '各部品の最大入力', density: 'compact', canvas: {width: 3840, height: 2160, minText: 24}} as const;

function schemaFor(shape: Shape, value: Json): Shape {
  const kind = Array.isArray(value) ? 'array' : typeof value;
  return shape.oneOf?.find(s => s.type === kind || (s.type === 'integer' && kind === 'number')) ?? shape;
}

function inflate(value: Json, input: Shape, random: () => number, key = '', levels = 3): Json {
  const shape = schemaFor(input, value);
  if (typeof value === 'string' && shape.maxLength && !shape.enum && !shape.pattern && !reference.has(key)) {
    return Array.from({length: key === 'tags' ? Math.min(8, shape.maxLength) : shape.maxLength}, () => alphabet[Math.floor(random() * alphabet.length)]).join('');
  }
  if (Array.isArray(value) && shape.items && value.length) {
    const count = key === 'children' || key === 'because' ? Math.min(levels > 0 ? 4 : value.length, shape.maxItems ?? value.length) : shape.maxItems ?? value.length;
    const sample = value.find(v => typeof v === 'object' && v !== null && !Array.isArray(v) && !('section' in v)) ?? value[0]!;
    const items = Array.from({length: count}, (_, i) => {
      const old = value[i] ?? sample;
      const next = inflate(old, shape.items!, random, key, levels - 1);
      if (i >= value.length && next && typeof next === 'object' && !Array.isArray(next) && typeof next['id'] === 'string') next['id'] = `n${i}`;
      return next;
    });
    return items;
  }
  if (value && typeof value === 'object' && !Array.isArray(value) && shape.properties) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [
      k, inflate(v, shape.properties?.[k] ?? {}, random, key === 'tags' && k === 'text' ? key : k, levels),
    ]));
  }
  return value;
}

const graphFields: Record<string, [string, string]> = {
  flowchart: ['nodes', 'edges'], causeTree: ['nodes', 'links'], pdpc: ['nodes', 'links'], relationDiagram: ['nodes', 'links'],
  stateDiagram: ['states', 'transitions'], classDiagram: ['classes', 'relations'], dependencyNetwork: ['nodes', 'edges'],
  sankey: ['nodes', 'links'], causalLoop: ['nodes', 'links'],
  swimlane: ['steps', 'flows'], bpmn: ['nodes', 'flows'], sequence: ['actors', 'steps'],
};

function graphLinks(part: ObjectValue, shape: Shape, random: () => number): void {
  const fields = graphFields[String(part['type'])];
  if (!fields) return;
  const [nodes, links] = fields;
  const entities = part[nodes] as ObjectValue[], list = part[links] as ObjectValue[];
  const linkShape = shape.properties?.[links];
  if (!entities?.length || !list?.length || !linkShape?.maxItems || !linkShape.items) return;
  const pairs = entities.flatMap((a, i) => entities.slice(i + 1).map((b, j) => ({from: a['id']!, to: b['id']!, order: j === 0 ? -1 : random()})));
  const keep = ['pdpc', 'sequence', 'classDiagram', 'bpmn'].includes(String(part['type'])) ? 0 : 1;
  const template = list[0]!;
  part[links] = pairs.sort((a, b) => a.order - b.order).slice(0, linkShape.maxItems).map(({from, to}, i) => ({
    ...template, from: keep && i % 7 === 6 && part['type'] === 'causeTree' && from !== entities[0]!['id'] ? [from, entities[0]!['id']!] : from, to,
    ...(part['type'] === 'sankey' ? {value: i + 1} : {}),
  }));
  if (part['type'] === 'swimlane' || part['type'] === 'bpmn') {
    const lanes = (part['lanes'] as ObjectValue[]).slice(0, 8);
    part['lanes'] = lanes;
    entities.forEach((node, i) => { node['lane'] = lanes[i % lanes.length]!['id']!; delete node['col']; delete node['row']; });
    if (part['type'] === 'swimlane') {
      part['cols'] = 'auto';
      delete part['phases'];
    }
  }
  if (part['type'] === 'bpmn') entities.forEach((node, i) => {
    node['kind'] = i === 0 ? 'start' : i === entities.length - 1 ? 'end' : 'task';
    node['label'] ??= '手続き';
  });
  if (part['type'] === 'dependencyNetwork') entities.forEach((node, i) => { node['kind'] = `工程${i % 4}`; });
}

function coupledSizes(part: ObjectValue): void {
  const vectors: Record<string, [string, string, string?][]> = {
    journeyMap: [['stages', 'lanes', 'cells']],
    raci: [['roles', 'assignments']],
    harvey: [['cols', 'values']],
    heatmap: [['cols', 'values']],
    compare: [['cols', 'cells']],
    matrix: [['cols', 'cells'], ['cols', 'weights']],
    qfd: [['characteristics', 'relations']],
    lines: [['categories', 'series', 'values']],
    combo: [['categories', 'series', 'values']],
    radar: [['axes', 'series', 'values']],
    strategyCanvas: [['factors', 'series', 'values']],
    stackedBars: [['series', 'columns', 'values']],
    mekko: [['series', 'columns', 'values']],
    checkSheet: [['columns', 'items', 'counts']],
  };
  for (const [axis, field, key] of vectors[String(part['type'])] ?? []) {
    const width = (part[axis] as Json[]).length;
    const resize = (values: Json[]) => Array.from({length: width}, (_, i) => values[i % values.length]!);
    if (field === 'weights') {
      if (part[field]) part[field] = resize(part[field] as Json[]);
    } else {
      part[field] = (part[field] as Json[]).map(entry => {
        if (key) {
          const item = entry as ObjectValue;
          return {...item, [key]: resize(item[key] as Json[])};
        }
        return resize(entry as Json[]);
      });
    }
  }
}

function textLength(value: Json): number {
  if (typeof value === 'string') return value.length;
  if (value && typeof value === 'object') return Object.values(value).reduce<number>((sum, v) => sum + textLength(v), 0);
  return 0;
}
function shorten(value: Json, fraction: number, key = ''): Json {
  if (typeof value === 'string' && !reference.has(key) && /[^\x00-\x7f]/.test(value)) return value.slice(0, Math.max(1, Math.floor(value.length * fraction)));
  if (Array.isArray(value)) return value.map(v => shorten(v, fraction, key));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shorten(v, fraction, k)]));
  return value;
}

function atLimit(type: string, template: ObjectValue, shape: Shape, random: () => number, nodeLimit?: number): ObjectValue {
  const part = inflate(template, shape, random) as ObjectValue;
  if (nodeLimit && Array.isArray(part['nodes'])) part['nodes'] = part['nodes'].slice(0, nodeLimit);
  if (type === 'causeTree') delete part['coreDriver'];
  graphLinks(part, shape, random);
  coupledSizes(part);
  if (type === 'tree' || type === 'mindmap') {
    const branch = (count: number, depth: number): ObjectValue => {
      const label = inflate('節', {maxLength: 120}, random);
      if (count === 1) return {label};
      const width = Math.min(count - 1, depth === 1 ? 8 : 4);
      const group = Math.floor((count - 1) / width), extra = (count - 1) % width;
      return {label, children: Array.from({length: width}, (_, i) => branch(group + Number(i < extra), depth - 1))};
    };
    part['root'] = branch(60, 3);
    if (type === 'mindmap') part['maxNodeW'] = 'auto';
  }
  if (type === 'faultTree') {
    const child = (count: number, levels: number): ObjectValue => {
      const label = inflate('事象', {maxLength: 60}, random);
      if (count <= 1) return {label, kind: 'basic'};
      const width = Math.min(count - 1, levels === 1 ? 6 : 3);
      const group = Math.floor((count - 1) / width), extra = (count - 1) % width;
      return {label, gate: 'and', children: Array.from({length: width}, (_, i) => child(group + Number(i < extra), levels - 1))};
    };
    part['top'] = child(30, 4);
  }
  if (type === 'chevron') part['rows'] = 'auto';
  if (type === 'table') part['rows'] = Array.from({length: 30}, () =>
    Array.from({length: 8}, () => inflate('表', {maxLength: 120}, random)));
  if (type === 'raci') part['assignments'] = Array.from({length: 15}, (_, i) =>
    Array.from({length: 8}, (_, j) => i % 8 === j ? 'A' : 'R'));
  if (type === 'whyWhyTree') {
    const whys = part['whys'] as ObjectValue[];
    whys.forEach(why => { why['because'] = (why['because'] as ObjectValue[]).slice(0, 3); });
    const last = whys.at(-1)?.['because'] as ObjectValue[] | undefined;
    if (last?.[2]) delete last[2]['measure'];
  }
  if (type === 'lines') (part['series'] as ObjectValue[]).slice(6).forEach(series => { series['ideal'] = true; });
  if (type === 'combo') (part['series'] as ObjectValue[]).forEach((series, i) => { series['type'] = i < 3 ? 'bar' : 'line'; });
  if (type === 'treemap') (part['items'] as ObjectValue[]).forEach((item, i) => {
    item['children'] = (item['children'] as ObjectValue[]).slice(0, i < 10 ? 3 : 2);
  });
  if (type === 'affinity') (part['groups'] as ObjectValue[]).forEach((group, i) => {
    group['cards'] = (group['cards'] as Json[]).slice(0, i < 4 ? 5 : 4);
  });
  if (type === 'boxplot') (part['groups'] as ObjectValue[]).forEach(group => { group['values'] = (group['values'] as Json[]).slice(0, 100); });
  if (type === 'pert') (part['tasks'] as ObjectValue[]).forEach((task, i, tasks) => {
    task['predecessors'] = tasks.slice(Math.max(0, i - 3), i).map(p => p['id']!);
  });
  if (type === 'concentric') {
    part['layout'] = 'stack';
    delete part['labels'];
    part['sectors'] = Array.from({length: 8}, () => ({label: inflate('区', {maxLength: 24}, random)}));
    part['marks'] = Array.from({length: 24}, () => ({
      label: inflate('印', {maxLength: 30}, random), sector: 1, ring: 2,
    }));
  }
  if (type === 'board') {
    const ids = Array.from({length: 24}, (_, i) => `n${i}`);
    part['areas'] = Array.from({length: 12}, (_, i) => ids.slice(i * 2, i * 2 + 2).join(' '));
    part['cols'] = [1, 1];
    part['nodes'] = ids.map(id => ({id, title: inflate('箱', {maxLength: 60}, random), body: inflate('文', {maxLength: 120}, random)}));
    part['links'] = ids.flatMap((id, i) => ids.slice(i + 1, i + 3).map(to => ({
      from: id, to, fromSide: 'bottom', toSide: 'top',
    }))).slice(0, 40);
  }
  if (type === 'burndown' || type === 'burnup') {
    part['days'] = 60;
    if (type === 'burnup') part['scope'] = Array.from({length: 61}, (_, i) => 36 + Math.floor(i / 5));
  }
  if (type === 'quadrant') delete part['cells'];
  if (type === 'waterfall') part['steps'] = (part['steps'] as ObjectValue[]).map((step, i) => ({label: step['label']!, value: i % 2 ? -30 : 60}));
  if (type === 'venn') part['sets'] = (part['sets'] as ObjectValue[]).map((entry, i) => ({...entry, name: `s${i}`}));
  if (type === 'venn') part['overlaps'] = [[0, 1], [0, 2], [1, 2], [0, 1, 2]].map(ids => ({sets: ids.map(i => `s${i}`), label: inflate('重', {maxLength: 20}, random)}));
  return maximizeValid(part, template);
}

function maximizeValid(candidate: ObjectValue, template: ObjectValue): ObjectValue {
  const issues = (part: ObjectValue) => {
    const length = textLength(part);
    const shortened = length > MAX_TOTAL_TEXT ? shorten(part, MAX_TOTAL_TEXT / length) : part;
    return validateSpec({...settings, parts: [shortened]});
  };
  const valid = (part: ObjectValue) => issues(part).every(issue => textOverflow(issue.message) !== undefined);
  if (valid(candidate)) return candidate;
  if (process.env['EDGE_BUDGET_PART_DIAGNOSTICS']) console.error(candidate['type'], issues(candidate).slice(0, 3));
  // Some maxima depend on other fields (e.g. one date range for the whole table).
  // Preserve the expanded groups that are valid together.
  let part = {...template};
  for (const [key, value] of Object.entries(candidate)) {
    let next = {...part, [key]: value};
    if (!valid(next) && Array.isArray(value)) {
      for (let count = value.length - 1; count > 0; count--) {
        next = {...part, [key]: value.slice(0, count)};
        if (valid(next)) break;
      }
    }
    if (valid(next)) part = next;
  }
  return part;
}

function textOverflow(message: string): number | undefined {
  const count = /^holds (\d+) characters of text;/.exec(message)?.[1];
  return count === undefined ? undefined : Number(count);
}

function fitText(parts: ObjectValue[], label: string): typeof settings & {parts: ObjectValue[]} {
  for (;;) {
    const spec = {...settings, parts};
    const invalid = validateSpec(spec);
    if (!invalid.length) return spec;
    const count = textOverflow(invalid[0]!.message);
    if (count === undefined) throw new Error(`${label}: ${JSON.stringify(invalid)}`);
    const next = parts.map(p => shorten(p, MAX_TOTAL_TEXT / count) as ObjectValue);
    if (textLength(next) === textLength(parts)) throw new Error(`${label}: the text cannot be shortened further`);
    parts = next;
  }
}

function prefixIds(part: ObjectValue, index: number): ObjectValue {
  const ids = new Set<string>();
  const collect = (value: Json) => {
    if (Array.isArray(value)) value.forEach(collect);
    else if (value && typeof value === 'object') {
      if (typeof value['id'] === 'string') ids.add(value['id']);
      Object.values(value).forEach(collect);
    }
  };
  collect(part);
  const prefix = (value: Json, key = ''): Json => {
    if (Array.isArray(value)) return value.map(v => prefix(v, key));
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, prefix(v, k)]));
    if (typeof value !== 'string') return value;
    return value.replace(key === 'areas' ? /\S+/g : /^[^:]+/, id => ids.has(id) ? `p${index}-${id}` : id);
  };
  return prefix(part) as ObjectValue;
}

const jobs: Example[] = [];
for (const {type, example, schema} of partCatalog()) {
  const shape = schema as Shape, template = example as ObjectValue;
  for (const seed of [19, 97, 211, 719, 2027]) {
    let state = seed;
    const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32;
    const make = (nodes?: number) => atLimit(type, template, shape, random, nodes);
    const figureParts = Array.from({length: 4}, (_, i) => prefixIds(make(), i));
    // A ladder has fixed ids, so a validated figure can contain only one.
    const spec = fitText(type === 'decisionLadder' ? figureParts.slice(0, 1) : figureParts, `${type}/${seed}`);
    if (type === 'decisionLadder') jobs.push({name: `${type}/${seed} four ladders rejected by schema`, call: ['render_diagram', {...spec, parts: figureParts}], project});
    jobs.push({name: `${type}/${seed} render_diagram`, call: ['render_diagram', spec], project});
    jobs.push({name: `${type}/${seed} check_diagram`, call: ['check_diagram', spec], project});
    jobs.push({name: `${type}/${seed} export_pptx`, call: ['export_pptx', spec], project, blankPng: true});
    const parts = type === 'causeTree' ? Array.from({length: 4}, (_, i) => prefixIds(make(7 + Number(i < 2)), i)) : spec.parts;
    const figure = fitText(parts, `${type}/${seed} deck`);
    const slides = [{title: '図', figure}, ...Array.from({length: 4}, (_, i) => type === 'decisionLadder' && i < 3
      ? {title: `ラダー ${i + 2}`, figure: fitText(figureParts.slice(i + 1, i + 2), type)}
      : {title: `本文 ${i + 1}`, lead: '図を説明する'})];
    const deck = {fit: 'fill', slides};
    jobs.push({name: `${type}/${seed} render_deck`, call: ['render_deck', deck], project});
    const {canvas: _canvas, ...columnFigure} = figure;
    const columns = [{figure: columnFigure}, {text: '条件'}, {text: '説明'}];
    jobs.push({name: `${type}/${seed} export_deck_pptx`, call: ['export_deck_pptx', {...deck, slides: [{title: '列', columns}, ...slides.slice(1)]}], project, blankPng: true});
  }
}
for (const job of jobs) console.log(JSON.stringify(job));
