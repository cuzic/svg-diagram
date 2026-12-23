// 予定カレンダー(ADR 0130)を、スマホ向けの幅 440 で描く。1 マスは 56px で、名前が入らない予定は番号の札になり、
// 図の下の一覧に日付つきで載る。数日続く帯の名前は、多くはそのまま入る。
// ビルド: svg-diagram build examples/calendar-narrow.ts --out examples/out/calendar-narrow.svg
import {calendar, diagram} from 'svg-diagram';
import {schedule} from './calendar.ts';

export default function define() {
  return diagram({theme: 'blue', title: '春の日程', width: 440}).add(calendar(schedule));
}
