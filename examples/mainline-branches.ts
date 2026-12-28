// 本線と枝分かれ: 本線の手順(chevron)の途中から下へ枝が出て、本線の段を飛ばして後ろの段へ戻る。上へ出る枝は本線に戻らずに終わる。
// 「手順を行、例外を列にした表」を図に替える形(ADR 0146 案 A)。枝の箱は row({cols: 本線の段の数}) の box({col}) で
// 本線の段の真上・真下の列に置き(間の段は span で埋める)、上下の線は辺を書いた直線にする(elbow にしない。
// 両端の x の違いが 12px 以内なら垂直にそろい、ラベルは線の横に出る)。ラベル付きの上下の線のために gap を広げる。
// ビルド: svg-diagram build examples/mainline-branches.ts --out examples/out/mainline-branches.svg
import {box, chevron, connect, diagram, row} from 'svg-diagram';

export default function define() {
  return diagram({theme: 'blue', title: '申し込みの手順と例外', width: 900, gap: 48, sourceLine: '出典: 説明用の例'}).add(
    row([box({title: '中止の連絡', id: 'u1', col: 3, dashed: true})], {cols: 6}),
    chevron([
      {label: '受付', id: 'c1'},
      {label: '審査', id: 'c2'},
      {label: '承認', id: 'c3'},
      {label: '契約', id: 'c4'},
      {label: '準備', id: 'c5'},
      {label: '開始', id: 'c6'},
    ]),
    row(
      [
        box({title: '前回の契約', id: 'b1', col: 2, dashed: true}),
        box({title: '変更点の確認', id: 'b2', col: 3, span: 2, dashed: true}),
        box({title: '更新の合意', id: 'b3', col: 5, dashed: true}),
      ],
      {cols: 6},
    ),
    connect('c3:top', 'u1:bottom', {label: '却下'}),
    connect('c2:bottom', 'b1:top', {label: '既存の顧客'}),
    connect('b1:right', 'b2:left'),
    connect('b2:right', 'b3:left'),
    connect('b3:top', 'c5:bottom', {label: '合意'}),
  );
}
