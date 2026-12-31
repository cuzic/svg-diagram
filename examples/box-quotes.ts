// box({quotes}) (ADR 0149): people's voices as small speech balloons under a box's text. The balloons flow left to right and wrap
// to the next row; in a row of boxes stretched to the same height, each box's balloons hang from its bottom edge, so they line up.
import {box, diagram, row} from 'svg-diagram';

export default function define() {
  return diagram({theme: 'blue', title: '段ごとの声', showTitle: true, legend: false}).add(
    row([
      box({title: '段 1', body: '始めたばかりの段', quotes: ['声の例 1', '声の例 2']}),
      box({title: '段 2', body: '慣れてきた段\n迷いが減る', quotes: ['声の例 3']}),
      box({title: '段 3', body: '人に教える段', quotes: ['声の例 4', '少し長い声の例 5']}),
    ]),
    box({title: '全体', body: '段をまたいで聞こえた声', tone: 'c1', quotes: ['声の例 6', '声の例 7', '声の例 8'], align: 'center'}),
  );
}
