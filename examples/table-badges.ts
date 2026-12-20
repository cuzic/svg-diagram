import {diagram, table} from 'svg-diagram';

// 表のセルに状態の札を置く（ADR 0114）: 語は太字、枠は箱のトーン
export default function define() {
  return diagram({theme: 'blue', title: '会議の議題と結果'}).add(
    table(
      [{label: '議題', flex: 3}, {label: '担当'}, {label: '結果', align: 'center'}],
      [
        ['新しい受付の流れ', '総務', {badge: '承認済', tone: 'new'}],
        ['点検の頻度の見直し', '設備', {badge: '異論あり', tone: 'danger'}],
        ['来期の予算の配分', '経理', {badge: '保留', tone: 'muted'}],
        {cells: ['研修の資料の更新', '人事', {badge: '差し戻し', tone: 'c4'}], tone: 'c1'},
        ['掲示の書式', '広報', {badge: '決定', tone: 'c5'}],
      ],
      {title: '第 3 回 運営会議'},
    ),
  );
}
