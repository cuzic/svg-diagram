import {diagram, combo, lines} from 'svg-diagram';

// 複合グラフ（面 + 右軸の棒）と積み上げの折れ線: 地域別の売上を面で積み、注文件数を右軸の棒で重ねる。下は同じ売上を折れ線で積み上げた累計（上の線が合計）。
export default function define() {
  const years = ['2022', '2023', '2024', '2025'];
  const domestic = [620, 660, 700, 740], overseas = [180, 260, 340, 430];
  return diagram({theme: 'blue', title: '地域別売上と注文件数', sourceLine: '出典: 説明用の例'}).add(
    combo(
      years,
      [
        {label: '国内売上', type: 'area', values: domestic},
        {label: '海外売上', type: 'area', values: overseas},
        {label: '注文件数', type: 'bar', axis: 'right', values: [3.1, 3.6, 4.2, 4.9]},
      ],
      {stackAreas: true, values: false, y: {unit: '億円'}, y2: {unit: '万件', min: 0, max: 10}},
    ),
    lines(
      [{label: '国内', values: domestic}, {label: '海外', values: overseas}],
      {x: {categories: years}, stack: true, y: {label: '売上の累計（億円）'}},
    ),
  );
}
