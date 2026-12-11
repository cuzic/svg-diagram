import {caption, diagram, steps} from 'svg-diagram';

// 意味を持たない色分けのトーン c1〜c6(ADR 0109): 色相を変え、白黒でも明るさの段で見分けられる。
// 意味が無いので legend: 'auto' は凡例に載せない。色に意味を持たせるなら、凡例の項目を書くか、箱の言葉で分かるようにする。
// ビルド: svg-diagram build examples/colour-tones.ts --out examples/out/colour-tones.svg
export default function define() {
  return diagram({theme: 'blue', title: '色分けのトーン', legend: 'auto', sourceLine: '出典: 説明用の例'}).add(
    caption('6 つの段階を色で分ける', {bold: true}),
    steps([
      {title: '集める', tone: 'c1'},
      {title: '選ぶ', tone: 'c2'},
      {title: '組む', tone: 'c3'},
      {title: '試す', tone: 'c4'},
      {title: '直す', tone: 'c5'},
      {title: '渡す', tone: 'c6'},
    ], {gap: 36}), // 6 boxes of 120px: an even split of the 900px row
  );
}
