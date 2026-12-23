// 予定カレンダー(ADR 0130)。曜日をそろえた表に、その日の予定・休みの日・数日続く帯を載せる。月をまたいでも 1 つの表で、
// 月の境は太い線と「5/1」の番号で示す。週をまたぐ帯は折り返し、▶ と ◀ の印で続きを示す。日付と予定はすべて架空。
// ビルド: svg-diagram build examples/calendar.ts --out examples/out/calendar.svg
import {calendar, diagram} from 'svg-diagram';

export const schedule = {
  from: '2031-04-20', to: '2031-05-10',
  events: [
    {on: '2031-04-22', label: '説明会'},
    {on: '2031-04-22', label: '懇親会', tone: 'c2'},
    {on: '2031-04-25', label: '締め切り', tone: 'danger'},
    {on: '2031-05-08', label: '見学会'},
  ],
  off: [{on: '2031-04-29', label: '休館'}, {from: '2031-05-03', to: '2031-05-05', label: '連休'}],
  spans: [{from: '2031-04-24', to: '2031-04-30', label: '合宿'}, {from: '2031-05-06', to: '2031-05-09', label: '研修', tone: 'c3'}],
} as const;

export default function define() {
  return diagram({theme: 'blue', title: '春の日程'}).add(calendar(schedule));
}
