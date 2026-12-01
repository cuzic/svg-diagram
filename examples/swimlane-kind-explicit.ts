import {diagram, swimlane} from 'svg-diagram';

// ADR 0089: events and gateways in a swimlane with explicit columns (phases, col): a start event, a gateway with two labelled branches
// (one into another lane, out of its bottom vertex), a merge (the nearer lane keeps the left side, the other turns into the bottom vertex) and an end event.
export default function define() {
  return diagram({theme: 'blue', title: '注文の処理（明示の列にイベントとゲートウェイ）'}).add(
    swimlane(
      [{id: 'cust', label: '顧客'}, {id: 'shop', label: '店舗'}, {id: 'ware', label: '倉庫'}],
      [
        {id: 's', lane: 'cust', kind: 'start', title: '注文'},
        {id: 'chk', lane: 'shop', title: '在庫を確認'},
        {id: 'g', lane: 'shop', kind: 'xor', title: '在庫'},
        {id: 'ship', lane: 'ware', title: '出荷する', body: '送り状を発行'},
        {id: 'sorry', lane: 'shop', title: '欠品を連絡', col: 4},
        {id: 'e', lane: 'cust', kind: 'end', title: '受け取り', col: 5},
      ],
      {
        phases: [{label: '受付', from: 1, to: 3}, {label: '対応', from: 4, to: 5}],
        flows: [
          {from: 's', to: 'chk'},
          {from: 'chk', to: 'g'},
          {from: 'g', to: 'ship', label: 'あり'},
          {from: 'g', to: 'sorry', label: 'なし'},
          {from: 'ship', to: 'e'},
          {from: 'sorry', to: 'e'},
        ],
      },
    ),
  );
}
