// 簡易地図(ADR 0126)を、スマホ向けの幅 440 で描く。架空の店舗の分布。経路は無く、番号と名前と目盛りだけ。
// 地点・座標はすべて架空。
// ビルド: svg-diagram build examples/geo-map-narrow.ts --out examples/out/geo-map-narrow.svg
import {diagram, geoMap} from 'svg-diagram';

export default function define() {
  return diagram({theme: 'teal', title: '店舗の分布', width: 440}).add(geoMap({
    places: [
      {lat: 33.318, lon: 131.472, label: '北店'},
      {lat: 33.241, lon: 131.508, label: '駅前店', tone: 'accent'},
      {lat: 33.229, lon: 131.611, label: '港店'},
      {lat: 33.186, lon: 131.455, label: '倉庫', tone: 'muted'},
      {lat: 33.272, lon: 131.566, label: '東店'},
    ],
  }));
}
