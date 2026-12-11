// The approval chip on a flowchart's arrow (ADR 0096 D4): before a refund is paid out, a person checks the amount the machine worked out.
import {diagram, flowchart} from 'svg-diagram';

const owners = [{id: 'ai', label: '機械の作業', tone: 'muted'}, {id: 'human', label: '人の判断', tone: 'accent'}] as const;

export default function define() {
  return diagram({theme: 'blue', title: '返金の手続き', showTitle: true, legend: 'auto'}).add(
    flowchart([
      {id: 's', kind: 'terminator', label: '返金の依頼'},
      {id: 'calc', label: '金額を計算', by: 'ai'},
      {id: 'pay', label: '振り込む', by: 'ai'},
      {id: 'mail', label: '控えを送る', by: 'ai'},
      {id: 'e', kind: 'terminator', label: '完了'},
    ], [
      {from: 's', to: 'calc'},
      {from: 'calc', to: 'pay', approval: {label: '上長が承認', by: 'human'}},
      {from: 'pay', to: 'mail'},
      {from: 'mail', to: 'e'},
    ], {owners}),
  );
}
