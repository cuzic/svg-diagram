import {blockArrow, box, diagram, group, row} from 'svg-diagram';

export default function define() {
  return diagram({theme: 'blue', title: '段の間の矢羽根', accept: {'gray-tone-collision': '段は題名の「段 1」〜「段 3」で書き分ける'}}).add(
    group([row([box({title: '集める', body: '記録を集める'}), box({title: '整える', body: '形をそろえる'})])], {title: '段 1', tone: 'c1', header: 'band'}),
    blockArrow({tone: 'c1'}),
    group([row([box({title: '比べる', body: '前の期と比べる'}), box({title: '見つける', body: '違いを挙げる'})])], {title: '段 2', tone: 'c2', header: 'band'}),
    blockArrow({tone: 'c2'}),
    group([box({title: '決める', body: '次の手を 1 つ選ぶ'})], {title: '段 3', tone: 'c3', header: 'band'}),
  );
}
