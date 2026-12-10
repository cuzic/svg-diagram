// The DSL equivalent of narrow-board.json. The examples golden build takes TypeScript sources.
import {areas, box, connect, diagram} from 'svg-diagram';

export default function define() {
  return diagram({theme: 'blue', title: '決定メモの共有先', showTitle: true, width: 440}).add(
    areas(['print memo web'], {
      print: box({title: '配布資料'}),
      memo: box({title: '決定メモ'}),
      web: box({title: 'サイト'}),
    }, {gap: 32}),
    connect('memo:left', 'print:right'),
    connect('memo:right', 'web:left'),
  );
}
