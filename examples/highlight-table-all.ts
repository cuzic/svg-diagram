// 表の全体: 要点の図（highlight-table-top.ts）と同じデータを、すべての行で描く。
import {diagram, table} from 'svg-diagram';
import {SITES} from './highlight-table-top.ts';

const diff = (n: number) => (n > 0 ? `+${n}` : String(n));

export default function define() {
  return diagram({theme: 'blue', title: '拠点ごとの問い合わせ件数（件）'}).add(
    table(
      [{label: '拠点'}, {label: '今期', align: 'right'}, {label: '前期', align: 'right'}, {label: '増減', align: 'right'}],
      SITES.map(s => [s.site, String(s.count), String(s.prev), diff(s.count - s.prev)]),
    ),
  );
}
