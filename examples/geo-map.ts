// 簡易地図(ADR 0126)。緯度・経度から、地点の位置関係と大まかな距離をひと目で見せる。北が上で、横の縮みは中央の緯度で直す。
// 番号つきの印と名前、立ち寄る順の点線(行きと帰り。同じ区間は並べる)、道の形の実線、架空の海岸線と湖の輪郭、距離の目盛りと北の印。
// bounds で、地点の南の海岸線まで入れる。
// 地点・座標・輪郭はすべて架空。
// ビルド: svg-diagram build examples/geo-map.ts --out examples/out/geo-map.svg
import {diagram, geoMap} from 'svg-diagram';

export const map = {
  places: [
    {id: 'st', lat: 37.452, lon: 140.061, label: '駅前'},
    {id: 'vw', lat: 37.588, lon: 140.193, label: '展望台'},
    {id: 'pk', lat: 37.531, lon: 139.982, label: '湖畔の公園'},
    {id: 'in', lat: 37.664, lon: 140.088, label: '宿', tone: 'accent'},
  ],
  routes: [
    {through: ['st', 'vw', 'in'], label: '行き'},
    {through: ['in', 'vw', 'pk', 'st'], label: '帰り'},
    {through: ['pk', 'st'], label: '湖の散歩道', path: [[139.986, 37.525], [139.999, 37.512], [140.021, 37.497], [140.030, 37.481], [140.047, 37.470], [140.058, 37.458]]},
  ],
  outlines: [
    [[139.90, 37.402], [139.98, 37.418], [140.05, 37.409], [140.12, 37.425], [140.21, 37.414], [140.30, 37.431]],
    [[139.958, 37.548], [139.972, 37.566], [139.995, 37.571], [140.012, 37.556], [140.003, 37.538], [139.978, 37.533], [139.958, 37.548]],
  ],
  bounds: {west: 139.92, south: 37.415, east: 140.28, north: 37.68},
  source: '輪郭: 例のための架空の線',
} as const;

export default function define() {
  return diagram({theme: 'blue', title: '旅の地図(行きと帰り)'}).add(geoMap(map));
}
