import {caption, diagram, image} from 'svg-diagram';

// 画面写真の注釈: 枠の番号は枠の外の空いた所（badge: 'auto'）、説明は枠から線を引いた札（note）。
// 上は写真の上の空いた所に自動で置き、下は写真の横の列に並べ（notes: 'right'）、拡大の小窓（zooms）とクリックの印（clicks）を足す。
// 座標は元の画像のピクセル（units: 'px'）。
export default function define() {
  const marks = [
    {id: 'pot', rect: [34, 62, 66, 54], tone: 'danger', label: '1', note: '火の元。鍋を置いたまま離れない'},
    {id: 'window', rect: [145, 15, 80, 69], label: '2', note: '換気のために開ける'},
  ] as const;
  return diagram({theme: 'blue', title: '画面写真に説明を付ける'}).add(
    caption('note を写真の上の空いた所に置く', {bold: true, tone: 'text'}),
    image('./assets/kitchen.png', {alt: '台所。左にコンロと赤い鍋、右に窓がある', width: 600, units: 'px', badge: 'auto', marks: [...marks]}),
    caption('notes: \'right\' で写真の横に並べ、zooms で拡大する', {bold: true, tone: 'text'}),
    image('./assets/kitchen.png', {
      alt: '台所。左にコンロと赤い鍋、右に窓がある', units: 'px', crop: [0, 10, 240, 130], notes: 'right', badge: 'auto',
      marks: [{id: 'pot2', rect: [34, 62, 66, 54], tone: 'danger', label: '1', note: '火の元。鍋を置いたまま離れない'}],
      zooms: [{rect: [149, 19, 72, 61], scale: 1.5}],
      clicks: [{at: [185, 50]}],
    }),
  );
}
