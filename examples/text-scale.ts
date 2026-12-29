import {box, connect, diagram, row} from 'svg-diagram';

// 電子書籍向けの図（ADR 0144）: preset: 'ebook' は幅 640・textScale: 1.25。文字（本文 14px → 18px）と矢印のラベルが大きくなり、
// 余白・間隔・線の太さは変わらない。案件の図すべてにするなら .svg-diagram.json に "preset": "ebook"。
// ビルド: svg-diagram build examples/text-scale.ts --out examples/out/text-scale.svg
export default function define() {
  const order = box({id: 'order', title: '注文', body: '画面で受付'});
  const stock = box({id: 'stock', title: '在庫の確認', body: '数を引く'});
  const ship = box({id: 'ship', title: '発送', body: '翌日に出す'});
  return diagram({theme: 'blue', title: '注文から発送まで', legend: false, preset: 'ebook'}).add(
    row([order, stock, ship], {gap: 72}),
    connect(order.right, stock.left, {label: '依頼'}),
    connect(stock.right, ship.left, {label: '引当'}),
  );
}
