// 要点の図と表の全体を、1 つの .ts の 2 つの名前付き export で描く（ADR 0148）。
// デッキの JSON は "figure": "highlight-table.ts#top" と "highlight-table.ts#all" で名指しする（examples/highlight-table-named-deck.json）。
// データはここに 1 度だけ書く。export の間で共有するデータは書き換えない（sort() などは写しにする。描く順で図が変わるため）。
import {bars, diagram, table} from 'svg-diagram';

/** 拠点ごとの問い合わせ件数（説明用の作り話の数字）。 */
const SITES = [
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

const diff = (n: number) => (n > 0 ? `+${n}` : String(n));

/** 要点の図: 上位 3 拠点だけ。 */
export function top() {
  const best = [...SITES].sort((a, b) => b.count - a.count).slice(0, 3);
  return diagram({theme: 'blue', title: '問い合わせの多い 3 拠点（件）'}).add(
    bars(best.map((s, i) => ({label: s.site, value: s.count, tone: i === 0 ? 'accent' : 'muted'})), {max: 500}),
  );
}

/** 表の全体: すべての拠点。 */
export function all() {
  return diagram({theme: 'blue', title: '拠点ごとの問い合わせ件数（件）'}).add(
    table(
      [{label: '拠点'}, {label: '今期', align: 'right'}, {label: '前期', align: 'right'}, {label: '増減', align: 'right'}],
      SITES.map(s => [s.site, String(s.count), String(s.prev), diff(s.count - s.prev)]),
    ),
  );
}

// 既定の export は build・check が描く図（デッキは #top・#all で名指しする）
export default top;
