import {box, connect, diagram, group, row} from 'svg-diagram';

// 箱の幅を中身に合わせる（ADR 0144 D3）: box({fit: 'content'}) は、最も広い行 + 左右の余白の幅になる。
// 既定の row では残りの幅をほかの箱が分け、全部が fit の row は中央に寄る。row の外の箱は置かれた場所の中央。
// ビルド: svg-diagram build examples/box-fit-content.ts --out examples/out/box-fit-content.svg
export default function define() {
  const start = box({id: 'start', title: '受付', fit: 'content'});
  const review = box({id: 'review', title: '審査', body: '書類と条件を確かめ、足りないものがあれば申込者に問い合わせる'});
  const done = box({id: 'done', title: '完了', fit: 'content'});
  return diagram({theme: 'blue', title: '申し込みの流れ', legend: false}).add(
    row([start, review, done], {gap: 56}),
    connect(start.right, review.left, {label: '回す'}),
    connect(review.right, done.left, {label: '通す'}),
    group([
      box({title: '決まり', body: '申し込みは 1 人 1 件まで', fit: 'content'}),
    ], {title: '補足'}),
    row([box({title: '窓口', fit: 'content'}), box({title: 'Web サイト', fit: 'content'}), box({title: '電話', fit: 'content'})]),
  );
}
