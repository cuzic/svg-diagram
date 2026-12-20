// The approval chip on a swimlane's flow (ADR 0096 D4): the assistant drafts the leave request's reply, and it goes back to the
// applicant only after the team lead approves it. The chip sits on the flow, where a condition would.
import {diagram, swimlane} from 'svg-diagram';

const owners = [{id: 'ai', label: '機械の作業', tone: 'muted'}, {id: 'human', label: '人の判断', tone: 'changed'}] as const;

export default function define() {
  return diagram({theme: 'blue', title: '休暇の申請', showTitle: true, legend: 'auto'}).add(
    swimlane(
      [{id: 'me', label: '申請する人'}, {id: 'bot', label: '受付の係'}, {id: 'lead', label: 'チームの長'}],
      [
        {id: 'ask', lane: 'me', title: '申請を出す'},
        {id: 'check', lane: 'bot', title: '日数を調べる', by: 'ai'},
        {id: 'ok', lane: 'lead', title: '承認する', by: 'human'},
        {id: 'tell', lane: 'me', title: '結果を見る'},
      ],
      {
        owners,
        colGap: 96,
        flows: [
          {from: 'ask', to: 'check'},
          {from: 'check', to: 'ok', approval: {label: '長が確認', by: 'human'}},
          {from: 'ok', to: 'tell'},
        ],
      },
    ),
  );
}
