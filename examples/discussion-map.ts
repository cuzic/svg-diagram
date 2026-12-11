import {diagram, discussionMap} from 'svg-diagram';
import type {DiscussionEdge, DiscussionNode} from 'svg-diagram';

export const nodes: DiscussionNode[] = [
  {id: 'I1', kind: 'issue', label: '新しい問い合わせ窓口をどの方法で試験導入するか'},
  {id: 'P1', kind: 'position', label: '既存のフォームを改修する'},
  {id: 'P2', kind: 'position', label: '小規模な専用窓口を新設する'},
  {id: 'R1', kind: 'argument', label: '受付後の確認と引き継ぎを同じ画面で見られ、当番が代わっても経緯を追いやすい', evidence: [{id: 'u-017', label: '運用担当'}]},
  {id: 'R2', kind: 'argument', label: '入力項目が増えると、スマートフォンでの入力が途中で止まるおそれ'},
  {id: 'R3', kind: 'argument', label: '引き継ぎ画面の便利さは、どちらの案でも実測していない'},
  {id: 'R4', kind: 'argument', label: '試験期間の終了時に設定を独立して戻せる'},
  {id: 'D1', kind: 'decision', label: 'まず既存フォームの改修案で試験する'},
  {id: 'C1', kind: 'condition', label: '試験は二週間に限り、従来の窓口も残す'},
  {id: 'Q1', kind: 'question', label: 'スマートフォンでの入力完了率は変わるか'},
  {id: 'A1', kind: 'action', label: '試験後に入力完了率と引き継ぎ時間を確認する'},
];

export const edges: DiscussionEdge[] = [
  {kind: 'responds_to', from: 'P1', to: 'I1'},
  {kind: 'responds_to', from: 'P2', to: 'I1'},
  {kind: 'supports', from: 'R1', to: 'P1'},
  {kind: 'supports', from: 'R1', to: 'P2'},
  {kind: 'objects_to', from: 'R2', to: 'P1'},
  {kind: 'objects_to', from: 'R3', to: 'R1'},
  {kind: 'supports', from: 'R4', to: 'P2'},
  {kind: 'resolves', from: 'D1', to: 'I1'},
  {kind: 'adopts', from: 'D1', to: 'P1'},
  {kind: 'responds_to', from: 'C1', to: 'D1'},
  {kind: 'responds_to', from: 'Q1', to: 'R2'},
  {kind: 'assigns', from: 'D1', to: 'A1'},
  {kind: 'evidence', from: 'R3', to: 'u-024', label: '品質担当'},
];

// The same input at another width: discussionExample(420) draws the tree (the graph does not fit 420px).
export function discussionExample(width = 940) {
  return diagram({theme: 'blue', width, legend: false, title: '論点・賛否マップ'})
    .add(discussionMap(nodes, edges));
}

export default () => discussionExample();
