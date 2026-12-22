// 道のり図(ADR 0125)。1 日の道のりを、時間に比例した長さの縦の線で描く。滞在は太い帯、移動は点線で、移動の時間は前後の時刻から計算する。
// 2 本(行きと帰り)は同じ縮尺で、幅 940 では横に並ぶ。短すぎて文字が入らない区間には、時間を表さない細い線の余白が付く。
// ビルド: svg-diagram build examples/route-strip.ts --out examples/out/route-strip.svg
import {diagram, routeStrip} from 'svg-diagram';

export const strips = [
  {title: '行き', sub: '海沿いの道', leg: '車', stops: [
    {at: '9:10', label: '駅前'},
    {at: '11:25', until: '12:05', label: '展望台', note: '散歩'},
    {at: '12:35', until: '15:50', label: '植物園', note: '昼食'},
    {at: '17:15', label: '宿'},
  ]},
  {title: '帰り', leg: '車', stops: [
    {at: '9:20', label: '宿'},
    {at: '10:05', until: '11:45', label: '湖畔の公園', note: 'ボート'},
    {at: '13:10', label: '駅前'},
  ]},
] as const;

export default function define() {
  return diagram({theme: 'blue', title: '旅の道のり(行きと帰り)'}).add(routeStrip(strips));
}
