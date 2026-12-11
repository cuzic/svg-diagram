// Who does each step (ADR 0096 D4): the steps an AI drafts and the ones a person checks, told apart by colour, with the legend in the
// figure's own words.
import {diagram, steps} from 'svg-diagram';

const owners = [{id: 'ai', label: 'AI の作業', tone: 'muted'}, {id: 'human', label: '人の確認', tone: 'accent'}] as const;

export default function define() {
  return diagram({theme: 'blue', title: '下書きから公開まで', showTitle: true, legend: 'auto'}).add(
    steps([
      {title: '依頼', by: 'human'},
      {title: '下書き', by: 'ai'},
      {title: '確認', by: 'human'},
      {title: '整形', by: 'ai'},
      {title: '公開', by: 'human'},
    ], {numbered: true, owners}),
  );
}
