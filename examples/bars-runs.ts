import {bars, caption, diagram} from 'svg-diagram';

// 同じ測定を何回か繰り返した結果(runs): 棒は中央値(value を書けばその値)、縦の線が最小〜最大、点が 1 回ずつの値。
// 1 回だけの値を棒にすると、たまたまの値が結論に見える。回ごとの値を並べて、ばらつきも見せる(ADR 0104)。
// ビルド: svg-diagram build examples/bars-runs.ts --out examples/out/bars-runs.svg
export default function define() {
  const data = [
    {label: '手順書だけ', runs: [0.48, 0.61, 0.55]},
    {label: '例を 3 つ', runs: [0.66, 0.71, 0.69]},
    {label: '例と判定', runs: [0.82, 0.79, 0.88, 0.85, 0.84]},
  ];
  return diagram({theme: 'blue', title: '書き方ごとの正答率（3〜5 回の測定）', sourceLine: '出典: 説明用の例'}).add(
    caption('書き方ごとの正答率（棒は中央値、線は最小〜最大、点は各回）', {bold: true}),
    bars(data, {dir: 'v', max: 1, valueFormat: 2, height: 260}),
    caption('同じ測定を横向きで', {bold: true}),
    bars(data, {max: 1, valueFormat: 2}),
  );
}
