// 簡易地図(ADR 0126)。緯度・経度から、地点の位置関係と大まかな距離をひと目で見せる。北が上で、横の縮みは中央の緯度で直す。
// 番号つきの印と名前、立ち寄る順の点線(行きと帰り。同じ区間は並べる)、道の形の実線、架空の海岸線と湖の輪郭、距離の目盛りと北の印。
// bounds で、地点の南の海岸線まで入れる。
// 地点・座標・輪郭はすべて架空(座標は実在の土地と重ならないよう、外洋に置いた)。
// ビルド: svg-diagram build examples/geo-map.ts --out examples/out/geo-map.svg
import {diagram, geoMap} from 'svg-diagram';

export const map = {
  places: [
    {id: 'st', lat: 30.252, lon: 148.061, label: '駅前'},
    {id: 'vw', lat: 30.388, lon: 148.193, label: '展望台'},
    {id: 'pk', lat: 30.331, lon: 147.982, label: '湖畔の公園'},
    {id: 'in', lat: 30.464, lon: 148.088, label: '宿', tone: 'accent'},
  ],
  routes: [
    {through: ['st', 'vw', 'in'], label: '行き'},
    {through: ['in', 'vw', 'pk', 'st'], label: '帰り'},
    {through: ['pk', 'st'], label: '湖の散歩道', path: [[147.986, 30.325], [147.999, 30.312], [148.021, 30.297], [148.030, 30.281], [148.047, 30.270], [148.058, 30.258]]},
  ],
  outlines: [
    [[147.90, 30.202], [147.98, 30.218], [148.05, 30.209], [148.12, 30.225], [148.21, 30.214], [148.30, 30.231]],
    [[147.958, 30.348], [147.972, 30.366], [147.995, 30.371], [148.012, 30.356], [148.003, 30.338], [147.978, 30.333], [147.958, 30.348]],
  ],
  bounds: {west: 147.92, south: 30.215, east: 148.28, north: 30.48},
  source: '輪郭: 例のための架空の線',
} as const;

export default function define() {
  return diagram({theme: 'blue', title: '旅の地図(行きと帰り)'}).add(geoMap(map));
}
