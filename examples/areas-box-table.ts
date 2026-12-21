import {areas, box, chevron, connect, diagram} from 'svg-diagram';

// 箱の表: 中身は表だが、箱を areas() で縦横にそろえて表に見せる。左上は空き(.)、列の見出しは 1 段の矢羽根(chevron)、
// 行の見出しは muted の箱。PPTX では表ではなく箱と矢羽根の図形になり、セルの間に矢印を引ける。受け取った人が行を足す表なら table() にする。
export default function define() {
  return diagram({theme: 'blue', title: '部門ごとの現状・課題・打ち手', showTitle: false, legend: false, sourceLine: '出典: 説明用の例'}).add(
    areas(`
      .      head   head   head
      sales  s1     s2     s3
      dev    d1     d2     d3
    `, {
      head: chevron([{label: '現状'}, {label: '課題'}, {label: '打ち手'}]),
      sales: box({title: '営業', tone: 'muted'}),
      s1: box({body: '見積もりが担当者ごとに違う'}),
      s2: box({body: '粗利が案件ごとにぶれる'}),
      s3: box({title: '見積もりの型を作る', tone: 'solid'}),
      dev: box({title: '開発', tone: 'muted'}),
      d1: box({body: '手戻りが多い'}),
      d2: box({body: '要件が後から変わる'}),
      d3: box({title: '要件の凍結点を決める', tone: 'solid'}),
    }, {cols: [2, 3, 3, 3]}),
    connect('s3:bottom', 'd3:top', {label: '型が前提'}),
  );
}
