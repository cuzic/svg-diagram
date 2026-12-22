// 内蔵の人物のプリセット(person1〜person6)とロボット(preset: 'robot')を、8 つの表情で並べる。素材もライセンスも要らない(数だけから描く)。
// 6 人は髪型と眼鏡の組がどれも違うので、白黒でも見分けられる。最後のチャットは、同じ顔を小さな丸いアバターで描く。文言は仮のもの。
// ビルド: svg-diagram build examples/comic-cast.ts --out examples/out/comic-cast.svg
import {caption, chat, comic, diagram} from 'svg-diagram';
import type {ComicCast, ComicExpression} from 'svg-diagram';

const cast: Record<string, ComicCast> = {
  a: {name: 'A', preset: 'person1'}, b: {name: 'B', preset: 'person2'}, c: {name: 'C', preset: 'person3'},
  d: {name: 'D', preset: 'person4'}, e: {name: 'E', preset: 'person5'}, f: {name: 'F', preset: 'person6'}, bot: {name: 'ロボット', preset: 'robot'},
};
const EXPRESSIONS: readonly ComicExpression[] = ['neutral', 'smile', 'laugh', 'surprise', 'worry', 'angry', 'think', 'sad'];

/** One row of four panels: the six people in pairs, and the robot, all with one expression. */
const row = (expression: ComicExpression) => comic({
  version: 1, title: expression, layout: '4x1', numbering: false, cast,
  panels: [['a', 'b'], ['c', 'd'], ['e', 'f'], ['bot']].map((who, i) => ({
    id: `p${i + 1}`, dialogue: [],
    stage: who.map((w, j) => ({who: w, at: j === 0 ? 'left' as const : 'right' as const, expression})),
  })),
}, {aspect: '7:5', scope: expression});

export default function define() {
  const d = diagram({theme: 'blue', title: '内蔵の人物とロボット', width: 940, legend: false});
  for (const e of EXPRESSIONS) d.add(caption(e), row(e));
  return d.add(caption('chat'), chat({
    version: 1, title: 'チャットのアバター', cast: {me: {name: '自分'}, ...cast},
    dialogue: [...Object.keys(cast).map((who, i) => ({id: `m${i + 1}`, who, kind: 'say' as const, tpl: 'サンプルの文です。'})),
      {id: 'm8', who: 'me', kind: 'say', tpl: 'サンプルの返事です。'}],
  }));
}
