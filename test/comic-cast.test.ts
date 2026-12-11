// ADR 0117 (after ADR 0076 D4 / U4): the built-in people's fields (hair, hair colour, skin, glasses, top), the presets person1..person6, the robot,
// the advice comic-cast-similar, the one check comic() and chat() share, and the robot in a chat avatar. The data is made up for the test.
import test from 'node:test';
import assert from 'node:assert/strict';
import {renderChatBand} from '../lib/chat/emit.ts';
import {layoutChat} from '../lib/chat/layout.ts';
import {COMIC_GLASSES, COMIC_HAIRS, COMIC_PRESETS, PERSON_PRESETS, ROBOT_HUE, builtInLook, checkCastMember, similarCast, similarMessage} from '../lib/comic/cast.ts';
import {EXPRESSIONS} from '../lib/comic/character.ts';
import {COLOR, HEAD_R, rgb} from '../lib/comic/constants.ts';
import {renderComicBand} from '../lib/comic/emit.ts';
import {facePaint, faceSvg} from '../lib/comic/face.ts';
import {layoutComic} from '../lib/comic/layout.ts';
import {ROBOT_ANTENNA, ROBOT_ANTENNA_STROKE, ROBOT_CORNER, ROBOT_EAR, ROBOT_HALF, robotPaint, robotSvg} from '../lib/comic/robot.ts';
import {chat} from '../lib/dsl/chat.ts';
import {comic} from '../lib/dsl/comic.ts';
import {COMIC_HAIR, COMIC_SKIN, COMIC_TOP, PALETTE, wcagRatio} from '../lib/tokens.ts';
import type {ComicCast, ComicExpression, ComicHairColor, ComicSkin, ComicTop, ComicWorksheet} from '../lib/types/comic.ts';
import type {FaceLook} from '../lib/comic/face.ts';

const widthOf = (a: string) => a.length * 9;
const HEAD = {cx: 100, cy: 200};
const person = (look: Omit<FaceLook, 'kind'>, expression: ComicExpression = 'neutral') => faceSvg({...HEAD, expression}, {kind: 'face', ...look}, 276, 'ch-p1-me');
const robot = (expression: ComicExpression = 'neutral', hue = ROBOT_HUE) => robotSvg({...HEAD, expression}, hue, 276, 'ch-p1-bot');

const sheet = (cast: Record<string, ComicCast>, who = Object.keys(cast)): ComicWorksheet => ({version: 1, title: '図', layout: '1x2', cast, panels: [
  {id: 'p1', stage: who.slice(0, 3).map((w, i) => ({who: w, at: (['left', 'center', 'right'] as const)[i]!, expression: 'smile' as const})), dialogue: []},
  {id: 'p2', stage: who.slice(0, 1).map(w => ({who: w, at: 'left' as const, expression: 'sad' as const})), dialogue: []},
]});
const lay = (cast: Record<string, ComicCast>, who?: string[]) => layoutComic(comic(sheet(cast, who)), 0, 0, 0, widthOf);
const rulesOf = (findings: readonly {rule: string}[]) => findings.map(f => f.rule);

/** The strokes of a drawing in order: [d, stroke, width] of each unfilled <path>/<circle>. */
const strokes = (svg: string) => [...svg.matchAll(/<(path|circle)\b([^>]*?)\/?>/g)].flatMap(m => {
  const a = m[2]!, stroke = /stroke="([^"]+)"/.exec(a)?.[1], w = Number(/stroke-width="([\d.]+)"/.exec(a)?.[1]);
  const geometry = /\bd="([^"]+)"/.exec(a)?.[1] ?? /cx="([^"]+)" cy="([^"]+)" r="([^"]+)"/.exec(a)?.slice(1).join(',');
  return stroke === undefined || geometry === undefined || !a.includes('fill="none"') ? [] : [{d: geometry, stroke, w}];
});
/** Every paper keyline is followed by the ink line on the same path, 1.5px narrower on each side. */
const threeLayers = (svg: string): number => {
  const s = strokes(svg);
  let n = 0;
  s.forEach((st, i) => {
    if (st.stroke !== COLOR.paper) return;
    const line = s[i + 1];
    assert.ok(line && line.stroke === COLOR.ink && line.d === st.d && (st.w - line.w) / 2 === 1.5, `keyline ${i} is followed by its ink line`);
    n++;
  });
  return n;
};

test('ADR 0117 D2: the six presets are the table, and every two differ in the pair of hair style and glasses (told apart in black and white)', () => {
  assert.deepEqual([...COMIC_PRESETS], ['person1', 'person2', 'person3', 'person4', 'person5', 'person6', 'robot']);
  assert.deepEqual(PERSON_PRESETS, {
    person1: {hair: 'short', glasses: 'none', hairColor: 'black', skin: 'light', top: 'navy'},
    person2: {hair: 'long', glasses: 'none', hairColor: 'brown', skin: 'fair', top: 'orange'},
    person3: {hair: 'bob', glasses: 'round', hairColor: 'chestnut', skin: 'medium', top: 'teal'},
    person4: {hair: 'none', glasses: 'square', hairColor: 'gray', skin: 'tan', top: 'gray'},
    person5: {hair: 'short', glasses: 'round', hairColor: 'black', skin: 'brown', top: 'green'},
    person6: {hair: 'long', glasses: 'square', hairColor: 'blond', skin: 'light', top: 'purple'},
  });
  const shapes = Object.values(PERSON_PRESETS).map(p => `${p.hair} ${p.glasses}`);
  assert.equal(new Set(shapes).size, shapes.length);
  // the drawings, with every colour taken out, are different too
  const grey = (svg: string) => svg.replace(/(rgb|hsl)\([^)]*\)/g, 'c');
  const drawn = Object.keys(PERSON_PRESETS).map(p => {
    const look = builtInLook({x: {name: 'X', preset: p as 'person1'}}, 'x');
    assert.equal(look.kind, 'face');
    return grey(look.kind === 'face' ? person(look) : '');
  });
  assert.equal(new Set(drawn).size, 6);
});

test('ADR 0117 D3: the robot head (s, c) is inside the head circle: (s - c)·√2 + c ≦ HEAD_R, and so are the antenna and the ear bolts', () => {
  assert.ok((ROBOT_HALF - ROBOT_CORNER) * Math.SQRT2 + ROBOT_CORNER <= HEAD_R);
  assert.ok(ROBOT_ANTENNA.y + ROBOT_ANTENNA.r + ROBOT_ANTENNA_STROKE / 2 <= HEAD_R, 'the antenna ball with its outline');
  assert.ok(ROBOT_ANTENNA.y - ROBOT_ANTENNA.r > ROBOT_HALF, 'the ball is above the head');
  assert.ok(Math.hypot(ROBOT_EAR.out, ROBOT_EAR.half) <= HEAD_R, 'the ear bolts');
  // the head path's corner arcs are the corner radius, and its extremes are the half side
  const svg = robot();
  const head = strokes(svg).find(st => st.d.startsWith(`M${HEAD.cx - ROBOT_HALF + ROBOT_CORNER} ${HEAD.cy - ROBOT_HALF}h`));
  assert.ok(head, 'the head is a rounded square of the half side');
  assert.match(head.d, new RegExp(`a${ROBOT_CORNER} ${ROBOT_CORNER} 0 0 1`));
});

test('ADR 0117 D3: the robot has 8 expressions, each different, and the same input is the same SVG; its colours are rgb() / hsl(), never #rrggbb', () => {
  const all = EXPRESSIONS.map(e => robot(e));
  assert.equal(new Set(all).size, 8);
  assert.deepEqual(EXPRESSIONS.map(e => robot(e)), all);
  for (const [i, e] of EXPRESSIONS.entries()) {
    assert.ok(all[i]!.startsWith(`<g data-face="${e}" data-robot="">`));
    assert.doesNotMatch(all[i]!, /#[0-9a-fA-F]{3,6}\b/);
    assert.doesNotMatch(all[i]!, /<(text|use|filter|style|script|image)[ >]/);
  }
  assert.ok(all[0]!.includes(robotPaint(ROBOT_HUE).screen) && all[0]!.includes('hsl(210 '));
  assert.notEqual(robot('neutral', 30), all[0]);
  // think puts "…" on the screen (three dots in one path)
  assert.equal((all[EXPRESSIONS.indexOf('think')]!.match(/a1\.5 1\.5/g) ?? []).length, 6);
});

test('ADR 0117 D3: the robot\'s boundaries (head on the neck / torso / bolts, the neck, the screen, the chest plate) are three layers; the light marks have none', () => {
  for (const e of EXPRESSIONS) assert.equal(threeLayers(robot(e)), 4, e);
  const light = robotPaint(ROBOT_HUE).light;
  for (const st of strokes(robot('surprise'))) if (st.stroke === light) assert.ok(st.w <= 3.5);
  assert.ok(wcagRatio(PALETTE.text, PALETTE.bg) >= 15);
});

test('ADR 0076 D4 / U4 (4)(5): every skin x hair colour x top x hair style x glasses is deterministic and keeps the three-layer boundaries', () => {
  const skins = Object.keys(COMIC_SKIN) as ComicSkin[], hairs = Object.keys(COMIC_HAIR) as ComicHairColor[], tops = Object.keys(COMIC_TOP) as ComicTop[];
  assert.deepEqual([skins.length, hairs.length, tops.length], [6, 6, 9]);
  const pairs = {short: 2, long: 4, bob: 4, none: 1} as const;
  for (const hair of COMIC_HAIRS) for (const glasses of COMIC_GLASSES) {
    const shape = (svg: string) => svg.replace(/rgb\([^)]*\)/g, 'c');
    const base = person({hair, glasses, skin: 'fair', hairColor: 'black', top: 'navy'});
    assert.equal(threeLayers(base), pairs[hair] + (glasses === 'none' ? 0 : 1), `${hair} ${glasses}`);
    for (const skin of skins) for (const hairColor of hairs) for (const top of tops) {
      const svg = person({hair, glasses, skin, hairColor, top});
      assert.equal(svg, person({hair, glasses, skin, hairColor, top}));
      assert.equal(shape(svg), shape(base), `${hair} ${glasses} ${skin} ${hairColor} ${top}`);
      assert.doesNotMatch(svg, /#[0-9a-fA-F]{6}/);
    }
  }
  // the glasses' frame: the ink 2px with a keyline on both sides, and the eyes drawn over it
  const g = strokes(person({hair: 'short', glasses: 'round'})).filter(st => st.w === 2 || st.w === 5);
  assert.deepEqual(g.map(st => [st.stroke, st.w]), [[COLOR.paper, 5], [COLOR.ink, 2]]);
});

test('ADR 0076 D4: the colours: a named colour, else the hue, else brown hair and a gray top; fair is the skin token comic() has always used', () => {
  assert.equal(rgb(COMIC_SKIN.fair), COLOR.skin);
  assert.deepEqual(facePaint({kind: 'face', hair: 'bob'}), {hair: rgb(COMIC_HAIR.brown), skin: COLOR.skin, top: rgb(COMIC_TOP.gray)});
  assert.deepEqual(facePaint({kind: 'face', hue: 40, hair: 'short'}), {hair: 'hsl(40 35% 28%)', skin: COLOR.skin, top: 'hsl(40 45% 62%)'});
  assert.deepEqual(facePaint({kind: 'face', hue: 40, hair: 'short', hairColor: 'blond', skin: 'dark', top: 'red'}),
    {hair: rgb(COMIC_HAIR.blond), skin: rgb(COMIC_SKIN.dark), top: rgb(COMIC_TOP.red)});
});

test('ADR 0117 D1 / D2: how a cast entry is drawn: no face keeps the hue of its place; a face without hue takes the defaults; a preset under a face, field by field', () => {
  const cast: Record<string, ComicCast> = {
    a: {name: 'A'}, b: {name: 'B', face: {hair: 'bob'}}, c: {name: 'C', preset: 'person2', face: {glasses: 'round'}},
    d: {name: 'D', preset: 'person2', face: {hue: 120}}, e: {name: 'E', preset: 'robot'}, f: {name: 'F', face: {kind: 'robot', hue: 30}},
    g: {name: 'G', preset: 'robot', face: {hue: 300}},
  };
  assert.deepEqual(builtInLook(cast, 'a'), {kind: 'face', hue: 210, hair: 'short'});
  assert.deepEqual(builtInLook(cast, 'b'), {kind: 'face', hair: 'bob'});
  assert.deepEqual(builtInLook(cast, 'c'), {kind: 'face', hair: 'long', glasses: 'round', hairColor: 'brown', skin: 'fair', top: 'orange'});
  // a hue alone does not change a preset's colours: they are named (D2)
  const d = builtInLook(cast, 'd');
  assert.ok(d.kind === 'face');
  assert.deepEqual(facePaint(d), facePaint({kind: 'face', ...PERSON_PRESETS.person2}));
  assert.deepEqual(builtInLook(cast, 'e'), {kind: 'robot', hue: ROBOT_HUE});
  assert.deepEqual(builtInLook(cast, 'f'), {kind: 'robot', hue: 30});
  assert.deepEqual(builtInLook(cast, 'g'), {kind: 'robot', hue: 300});
  // the layout puts them on the stage, the same in every panel; the robot's mouth anchor is a person's
  const l = lay(cast, ['e', 'b', 'c']);
  assert.deepEqual(l.panels[0]!.heads.map(h => h.look.kind), ['robot', 'face', 'face']);
  assert.deepEqual(l.panels[1]!.heads[0]!.look, l.panels[0]!.heads[0]!.look);
  const r = l.panels[0]!.heads[0]!;
  assert.deepEqual([r.r, r.mouth], [HEAD_R, [r.cx, r.cy + 15.1]]);
  const svg = renderComicBand(l);
  assert.equal((svg.match(/data-robot=""/g) ?? []).length, 2);
});

test('comic-cast-similar: two people alike in every field, a preset and its spelled-out face, two robots of one hue; not the hue-only people, not an asset', () => {
  const advice = (cast: Record<string, ComicCast>) => lay(cast).findings.filter(f => f.rule === 'comic-cast-similar');
  assert.deepEqual(advice({a: {name: 'A'}, b: {name: 'B'}, c: {name: 'C'}}), []);
  assert.deepEqual(advice({a: {name: 'A', face: {hair: 'bob'}}, b: {name: 'B', face: {hair: 'bob', skin: 'fair'}}}).map(f => [f.severity, f.message]),
    [['advice', similarMessage(['a', 'b'])]]);
  assert.equal(advice({a: {name: 'A', face: {hue: 30}}, b: {name: 'B', face: {hue: 30, hair: 'short'}}}).length, 1);
  assert.equal(advice({a: {name: 'A', face: {hue: 30}}, b: {name: 'B', face: {hue: 31}}}).length, 0);
  assert.equal(advice({a: {name: 'A', preset: 'person4'}, b: {name: 'B', face: {...PERSON_PRESETS.person4}}}).length, 1);
  assert.equal(advice({a: {name: 'A', preset: 'person4'}, b: {name: 'B', preset: 'person4', face: {top: 'red'}}}).length, 0);
  assert.equal(advice({a: {name: 'A', preset: 'robot'}, b: {name: 'B', face: {kind: 'robot'}}}).length, 1, 'two robots of the default hue');
  assert.equal(advice({a: {name: 'A', preset: 'robot'}, b: {name: 'B', face: {kind: 'robot', hue: 30}}}).length, 0);
  assert.equal(advice({a: {name: 'A', asset: 'x'}, b: {name: 'B', asset: 'x'}}).length, 0);
  // a person in a hue is not like a preset with a named colour, even when the colours are near
  assert.equal(advice({a: {name: 'A', face: {hue: 0, hair: 'long'}}, b: {name: 'B', preset: 'person2'}}).length, 0);
  assert.deepEqual(similarCast({a: {name: 'A', preset: 'robot'}, b: {name: 'B', preset: 'robot'}, c: {name: 'C', preset: 'robot'}}, ['a', 'b', 'c']), [['a', 'b'], ['a', 'c']]);
  assert.deepEqual(similarCast({a: {name: 'A', preset: 'robot'}, b: {name: 'B', preset: 'robot'}, c: {name: 'C', preset: 'robot'}}, ['a', 'c']), [['a', 'c']]);
  // someone in the cast who is never on a stage is not compared
  assert.equal(advice({a: {name: 'A', preset: 'robot'}, b: {name: 'B', face: {hue: 10}}, c: {name: 'C', face: {hue: 20}}, d: {name: 'D', preset: 'robot'}}).length, 0);
  assert.deepEqual(similarCast({a: {name: 'A', preset: 'robot'}, b: {name: 'B', preset: 'robot'}}, ['b']), []);
});

test('ADR 0117 D4: one check for comic() and chat(): unknown preset, preset with asset, #rrggbb, an unknown field, a person\'s field on the robot', () => {
  const bad: [ComicCast, RegExp][] = [
    [{name: 'A', preset: 'person7' as 'person1'}, /preset "person7" is not one of/],
    [{name: 'A', preset: 'person1', asset: 'x'}, /preset and asset/],
    [{name: 'A', face: {top: '#ff0000' as 'red'}}, /face\.top "#ff0000".*not #rrggbb/],
    [{name: 'A', face: {skin: 'pink' as 'fair'}}, /face\.skin "pink" is not one of/],
    [{name: 'A', face: {hairColor: 'green' as 'black'}}, /face\.hairColor/],
    [{name: 'A', face: {glasses: 'oval' as 'round'}}, /face\.glasses/],
    [{name: 'A', face: {hair: 'curly' as 'bob'}}, /face\.hair "curly"/],
    [{name: 'A', face: {hue: 400}}, /face\.hue/],
    [{name: 'A', face: {colour: 'red'} as never}, /face\.colour is not a field/],
    [{name: 'A', face: {kind: 'cat'} as never}, /face\.kind "cat" is not one of robot/],
    [{name: 'A', face: {kind: 'robot', hair: 'long'} as never}, /face\.hair has no effect on the robot/],
    [{name: 'A', preset: 'robot', face: {glasses: 'round'}}, /face\.glasses has no effect on the robot/],
    [{name: 'A', preset: 'robot', face: {top: 'red'}}, /face\.top has no effect on the robot/],
    [{name: 'A', preset: 'person1', face: {kind: 'robot'}}, /preset person1 is a person/],
    [{name: 'A', face: [] as never}, /face is \{/],
  ];
  for (const [c, re] of bad) {
    assert.throws(() => checkCastMember('x()', 'a', c), re, JSON.stringify(c));
    assert.throws(() => comic(sheet({a: c})), /^Error: comic\(\): cast "a": /, JSON.stringify(c));
    assert.throws(() => chat({version: 1, title: 't', cast: {a: c}, dialogue: []}), /^Error: chat\(\): cast "a": /, JSON.stringify(c));
    assert.throws(() => chat(sheet({a: c})), re, 'a worksheet to chat() goes through comic()');
  }
  for (const c of [{name: 'A', preset: 'person3'}, {name: 'A', preset: 'robot', face: {hue: 0}}, {name: 'A', face: {kind: 'robot'}}, {name: 'A', face: {}},
    {name: 'A', face: {hue: 10, hair: 'none', hairColor: 'navy', skin: 'dark', glasses: 'square', top: 'yellow'}}] satisfies ComicCast[]) {
    assert.doesNotThrow(() => comic(sheet({a: c})));
    assert.doesNotThrow(() => chat({version: 1, title: 't', cast: {a: c}, dialogue: []}));
  }
});

test('ADR 0117 D4: chat draws the presets and the robot in the round avatar, and gives comic-cast-similar for the faces it draws', () => {
  const cast: Record<string, ComicCast> = {me: {name: '自分', preset: 'robot'}, bot: {name: 'ロボ', preset: 'robot'}, p: {name: 'P', preset: 'person3'}};
  const band = chat({version: 1, title: 't', cast, dialogue: [
    {id: 'a', who: 'bot', kind: 'say', tpl: '文です。'}, {id: 'b', who: 'p', kind: 'say', tpl: '文です。'}, {id: 'c', who: 'me', kind: 'say', tpl: '文です。'}]});
  const l = layoutChat(band, 0, 0, 0, widthOf);
  assert.deepEqual(l.avatars.map(a => a.look), [{kind: 'robot', hue: ROBOT_HUE}, builtInLook(cast, 'p')]);
  // me (on the right) has no face drawn, so the two robots are not reported
  assert.deepEqual(rulesOf(l.findings).filter(r => r === 'comic-cast-similar'), []);
  const svg = renderChatBand(l);
  assert.equal((svg.match(/data-robot=""/g) ?? []).length, 1);
  assert.match(svg, /<svg data-avatar-face="" [^>]*><g data-face="neutral" data-robot="">/);
  const two = layoutChat(chat({version: 1, title: 't', cast: {me: {name: '自分'}, a: {name: 'A', preset: 'robot'}, b: {name: 'B', preset: 'robot'}, c: {name: 'C', preset: 'robot'}}, dialogue: [
    {id: 'x', who: 'a', kind: 'say', tpl: '文です。'}, {id: 'y', who: 'b', kind: 'say', tpl: '文です。'}]}), 0, 0, 0, widthOf);
  assert.deepEqual(two.findings.filter(f => f.rule === 'comic-cast-similar').map(f => [f.where, f.severity]), [['chat', 'advice']]);
});
