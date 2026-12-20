import {bars, diagram} from 'svg-diagram';

// 棒の色分けと凡例（ADR 0113）: 6 本のうち 4 本を「クラウド型」、1 本を「パッケージ型」として色を変え、legend: 'auto' が凡例に載せる。
// 色は意味を持たないトーン c1〜c6 から選ぶ（棒はトーンの塗りと枠で、凡例の見本と同じ見た目）。数字は説明用の作り話。
// ビルド: svg-diagram build examples/bars-groups.ts --out examples/out/bars-groups.svg
export default function define() {
  return diagram({theme: 'blue', title: '製品ごとの問い合わせ件数', showTitle: true, legend: 'auto', sourceLine: '出典: 説明用の例'}).add(
    bars([
      {label: '製品 A', value: 42, group: 'cloud'},
      {label: '製品 B', value: 35, group: 'cloud'},
      {label: '製品 C', value: 28, group: 'cloud'},
      {label: '製品 D', value: 21, group: 'cloud'},
      {label: '製品 E', value: 12, group: 'box'},
      {label: '製品 F', value: 6},
    ], {dir: 'v', unit: '件', groups: [{id: 'cloud', label: 'クラウド型', tone: 'c3'}, {id: 'box', label: 'パッケージ型', tone: 'c4'}]}),
  );
}
