// 簡易地図(ADR 0126)を、スマホ向けの幅 440 で描く。架空の店舗の分布。経路は無く、番号と名前と目盛りだけ。
// 地点・座標はすべて架空(座標は実在の土地と重ならないよう、外洋に置いた)。
// ビルド: svg-diagram build examples/geo-map-narrow.ts --out examples/out/geo-map-narrow.svg
import {diagram, geoMap} from 'svg-diagram';

export default function define() {
  return diagram({theme: 'teal', title: '店舗の分布', width: 440}).add(geoMap({
    places: [
      {lat: 29.318, lon: 151.472, label: '北店'},
      {lat: 29.241, lon: 151.508, label: '駅前店', tone: 'accent'},
      {lat: 29.229, lon: 151.611, label: '港店'},
      {lat: 29.186, lon: 151.455, label: '倉庫', tone: 'muted'},
      {lat: 29.272, lon: 151.566, label: '東店'},
    ],
  }));
}
