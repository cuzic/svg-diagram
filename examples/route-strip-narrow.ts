// 道のり図(ADR 0125)を、スマホ向けの幅 440 で描く。1 本あたり 300px の幅が取れないので、2 本を縦に積む。縮尺は 2 本で同じ。
// ビルド: svg-diagram build examples/route-strip-narrow.ts --out examples/out/route-strip-narrow.svg
import {diagram, routeStrip} from 'svg-diagram';
import {strips} from './route-strip.ts';

export default function define() {
  return diagram({theme: 'blue', title: '旅の道のり(行きと帰り)', width: 440}).add(routeStrip(strips));
}
