// 本線と枝分かれ: 本線の手順(chevron)の途中から、下へ差し戻しの枝が出て後ろの段へ戻り、上へ戻らない枝が出る。
// 「手順を行、例外を列にした表」を図に替える形(ADR 0146 案 A)。枝の箱は row({cols: 本線の段の数}) の box({col}) で
// 本線の段の真上・真下の列に置き(間の段は span で埋める)、上下の線は route: 'straight' にする(12px 以内のずれは垂直にそろう)。
// ビルド: svg-diagram build examples/mainline-branches.ts --out examples/out/mainline-branches.svg
import {box, chevron, connect, diagram, row, spacer} from 'svg-diagram';

export default function define() {
  return diagram({theme: 'blue', title: '申し込みの手順と例外', width: 900, gap: 48, sourceLine: '出典: 説明用の例'}).add(
    row([box({title: '中止の連絡', id: 'u1', col: 3, dashed: true})], {cols: 6}),
    spacer(30),
    chevron([
      {label: '受付', id: 'c1'},
      {label: '審査', id: 'c2'},
      {label: '承認', id: 'c3'},
      {label: '契約', id: 'c4'},
      {label: '準備', id: 'c5'},
      {label: '開始', id: 'c6'},
    ]),
    spacer(40),
    row(
      [
        box({title: '差し戻し', id: 'b1', col: 2, dashed: true}),
        box({title: '修正', id: 'b2', col: 3, span: 2, dashed: true}),
        box({title: '再提出', id: 'b3', col: 5, dashed: true}),
      ],
      {cols: 6},
    ),
    connect('c3:top', 'u1:bottom', {label: '却下', route: 'straight'}),
    connect('c2:bottom', 'b1:top', {label: '不備', route: 'straight'}),
    connect('b1:right', 'b2:left'),
    connect('b2:right', 'b3:left'),
    connect('b3:top', 'c5:bottom', {label: '再審査', route: 'straight'}),
  );
}
