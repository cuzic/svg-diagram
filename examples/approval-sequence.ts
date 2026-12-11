// The approval chip on a sequence diagram's message (ADR 0096 D4): the assistant's draft reply goes to the customer only after a person
// at the desk approves it. The chip takes the message's place (and its number) above the arrow.
import {diagram, sequence} from 'svg-diagram';

const owners = [{id: 'ai', label: '機械の作業', tone: 'muted'}, {id: 'human', label: '人の判断', tone: 'accent'}] as const;

export default function define() {
  return diagram({theme: 'blue', title: '問い合わせへの返信', showTitle: true, legend: 'auto'}).add(
    sequence([
      {id: 'c', label: 'お客さま'},
      {id: 'bot', label: '下書き係', by: 'ai'},
      {id: 'desk', label: '窓口の担当', by: 'human'},
    ], [
      {from: 'c', to: 'bot', label: '問い合わせる'},
      {from: 'bot', to: 'desk', label: '返信の下書きを渡す'},
      {from: 'desk', to: 'c', approval: {label: '担当が確認して送る', by: 'human'}},
    ], {owners}),
  );
}
