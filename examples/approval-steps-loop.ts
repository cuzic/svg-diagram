// The approval chip on one arrow of a steps row with a way back (ADR 0096 D4, reviewed): only the gap that carries the chip widens, so the
// other steps keep their width and their titles stay on fewer lines. A rejected application goes back to be corrected.
import {diagram, steps} from 'svg-diagram';

const owners = [{id: 'ai', label: '機械の作業', tone: 'muted'}, {id: 'human', label: '人の判断', tone: 'accent'}] as const;

export default function define() {
  return diagram({theme: 'blue', title: '会員登録の受付', showTitle: true, legend: 'auto'}).add(
    steps([
      {title: '申込書を受け取る', by: 'ai'},
      {title: '記入もれを調べる', by: 'ai'},
      {title: '本人の確認書類を照らす', by: 'ai'},
      {title: '登録の可否を決める', by: 'human'},
      {title: '会員証を送る', by: 'ai'},
    ], {numbered: true, owners, loopBack: {from: 4, to: 2, label: '差し戻し'}, approvals: [{after: 4, label: '承認', by: 'human'}]}),
  );
}
