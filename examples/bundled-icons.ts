// The icons svg-diagram ships (ADR 0096 D2), used by name without installing them. The names here are ones this repository's
// svg-diagram.icons.json does not have: a project icon of the same name would be drawn instead. A JSON spec's `icon` always draws these.
import {diagram, sequence, steps} from 'svg-diagram';

export default function define() {
  return diagram({theme: 'blue', title: '同梱のアイコン', showTitle: true}).add(
    steps([
      {title: '依頼', icon: 'note'},
      {title: '下書き', icon: 'robot'},
      {title: '確認', icon: 'gate'},
      {title: '公開', icon: 'browser'},
      {title: '保管', icon: 'folder'},
    ], {numbered: true}),
    sequence([
      {id: 'plan', label: '予定表', icon: 'calendar'},
      {id: 'doc', label: '書類', icon: 'file'},
      {id: 'meter', label: '計器', icon: 'dial'},
    ], [
      {from: 'plan', to: 'doc', label: '締め切りを渡す'},
      {from: 'doc', to: 'meter', label: '進み具合を記録する'},
    ]),
  );
}
