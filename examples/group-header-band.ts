import {box, diagram, group, row} from 'svg-diagram';

// group の見出しを塗りの帯にする（ADR 0143）: header: 'band' で、題名が枠の色の帯に白い文字で載る。横に並べた帯の高さはそろう
// （右の題名は 2 行で、左の帯もその高さになる）。色は白黒でも分かれる c1 と c3 の組。
// ビルド: svg-diagram build examples/group-header-band.ts --out examples/out/group-header-band.svg
export default function define() {
  return diagram({theme: 'blue', title: '段ごとの見出し帯', legend: false, width: 560}).add(
    row([
      group([box({title: '計画', body: '目的と範囲を決める'}), box({title: '見積もり'})], {title: '段 1 計画', tone: 'c1', header: 'band'}),
      group([box({title: '実行', body: '小さく出して確かめる'}), box({title: '振り返り'})], {title: '段 2\n実行と振り返り', tone: 'c3', header: 'band'}),
    ]),
  );
}
