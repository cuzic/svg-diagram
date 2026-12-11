// The approval chip (ADR 0096 D4): a person checks the machine's comparison before the work goes on. The chip sits on the arrow after
// that step, in the colour of the owner who approves.
import {diagram, steps} from 'svg-diagram';

const owners = [{id: 'ai', label: 'AI・機械の作業', tone: 'muted'}, {id: 'human', label: '人の判断', tone: 'accent'}] as const;

export default function define() {
  return diagram({theme: 'blue', title: '見積書の下書きから送付まで', showTitle: true, legend: 'auto'}).add(
    steps([
      {title: 'AI が下書き', by: 'ai'},
      {title: '機械が照合', by: 'ai'},
      {title: '人が判断', by: 'human'},
      {title: '清書', by: 'ai'},
      {title: '送付', by: 'human'},
    ], {numbered: true, owners, approvals: [{after: 2, label: '確認', by: 'human'}]}),
  );
}
