import {diagram, discussionMap} from 'svg-diagram';
import type {DiscussionEdge, DiscussionNode} from 'svg-diagram';

// ADR 0115: a map before the decision. The proposer's preferred option is `recommended` (an accent outline and 推す案); nothing is adopted yet.
// The graph takes the figure's spare width: the issue at the left edge, the columns' boxes wider (the column of reasons the most).
export const nodes: DiscussionNode[] = [
  {id: 'I1', kind: 'issue', label: '図書室の貸出記録をどの方法で残すか'},
  {id: 'P1', kind: 'position', label: '紙の台帳を続ける'},
  {id: 'P2', kind: 'position', label: '表計算のシートに移す', recommended: true},
  {id: 'P3', kind: 'position', label: '貸出用の小さなアプリを作る'},
  {id: 'R1', kind: 'argument', label: '当番が慣れていて、新しい手順を覚えなくてよい'},
  {id: 'R2', kind: 'argument', label: '返却の遅れを一覧で探せる'},
  {id: 'R3', kind: 'argument', label: '作る人と直す人を決めないと、止まったときに困る'},
  {id: 'R4', kind: 'argument', label: '共有の設定を誤ると、借りた人の名前が見えてしまう'},
  {id: 'Q1', kind: 'question', label: '端末を貸出カウンターに置けるか'},
];

export const edges: DiscussionEdge[] = [
  {kind: 'responds_to', from: 'P1', to: 'I1'},
  {kind: 'responds_to', from: 'P2', to: 'I1'},
  {kind: 'responds_to', from: 'P3', to: 'I1'},
  {kind: 'supports', from: 'R1', to: 'P1'},
  {kind: 'supports', from: 'R2', to: 'P2'},
  {kind: 'supports', from: 'R2', to: 'P3'},
  {kind: 'objects_to', from: 'R3', to: 'P3'},
  {kind: 'objects_to', from: 'R4', to: 'P2'},
  {kind: 'responds_to', from: 'Q1', to: 'P2'},
];

export default () => diagram({theme: 'blue', width: 940, legend: false, title: '貸出記録の残し方(決める前)'}).add(discussionMap(nodes, edges));
