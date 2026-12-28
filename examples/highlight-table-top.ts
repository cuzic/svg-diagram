// 要点の図: 表の全体（highlight-table-all.ts）と同じデータから、上位 3 つだけを描く。
// データはここに 1 度だけ書き、表の全体はこれを import する（数字が 2 か所でずれない）。
// デッキでのつなぎ方は examples/highlight-table-deck.json（{ref:} はデッキの JSON に書く。.ts の図の中では置き換わらない）。
import {bars, diagram} from 'svg-diagram';

/** 拠点ごとの問い合わせ件数（説明用の作り話の数字）。 */
export const SITES = [
  {site: '拠点 A', count: 412, prev: 380},
  {site: '拠点 B', count: 368, prev: 371},
  {site: '拠点 C', count: 295, prev: 240},
  {site: '拠点 D', count: 210, prev: 205},
  {site: '拠点 E', count: 184, prev: 190},
  {site: '拠点 F', count: 151, prev: 149},
  {site: '拠点 G', count: 133, prev: 120},
  {site: '拠点 H', count: 98, prev: 101},
  {site: '拠点 I', count: 76, prev: 80},
  {site: '拠点 J', count: 54, prev: 52},
];

export default function define() {
  const top = [...SITES].sort((a, b) => b.count - a.count).slice(0, 3);
  return diagram({theme: 'blue', title: '問い合わせの多い 3 拠点（件）'}).add(
    bars(top.map((s, i) => ({label: s.site, value: s.count, tone: i === 0 ? 'accent' : 'muted'})), {max: 500}),
  );
}
