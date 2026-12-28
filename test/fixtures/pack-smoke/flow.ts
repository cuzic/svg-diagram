// The package smoke test (.github/workflows/package.yml): a small figure built and checked by the installed command.
import {diagram, flowchart} from 'svg-diagram';

export default function define() {
  return diagram({theme: 'blue', title: '申請の流れ'}).add(
    flowchart(
      [
        {id: 'a', kind: 'terminator', label: '申請'},
        {id: 'b', label: '確認する'},
        {id: 'c', kind: 'terminator', label: '完了'},
      ],
      [{from: 'a', to: 'b'}, {from: 'b', to: 'c'}],
    ),
  );
}
