import {cloud, diagram, legend} from 'svg-diagram';

// クラウド(対立解消図)で、話に出たことと推測で補ったことを見分ける。
// 箱は {text, tone: 'muted', dashed: true, tags} で灰色・破線の枠・札、前提は {tone: 'muted', tags} で灰色の番号・本文・注入の行・札。
// 札は箱も前提も 2 つまで、1 つ 4 文字まで。書かない箱・前提は今までと同じ。内容は作り話。
const inferred = [{text: '推測', tone: 'muted'}] as const;

export default function define() {
  return diagram({theme: 'blue', title: '品質とスピードのクラウド(推測の印つき)', sourceLine: '出典: 説明用の例'}).add(
    cloud(
      {
        a: '製品を成功させる',
        b: '品質を確保する',
        c: {text: '市場機会を逃さない', tone: 'muted', dashed: true, tags: inferred},
        d: '検証に時間をかける',
        d2: {text: '早くリリースする', tone: 'muted', dashed: true, tags: [{text: '要確認', tone: 'muted'}]},
      },
      {
        assumptions: [
          {on: 'bd', text: '品質確保には長い検証期間が必須だ', injection: '自動テストで検証を短くする'},
          {on: 'cd', text: '早いリリースとは全機能の一括公開だ', injection: '主要機能から段階的に公開する', tone: 'muted', tags: inferred},
          {on: 'dd', text: '検証を終えてからでないと公開できない', tone: 'muted', tags: inferred},
        ],
      },
    ),
    legend([{label: '話に出たこと'}, {label: '推測で補ったこと', tone: 'muted', dashed: true}]),
  );
}
