import {diagram, em, table} from 'svg-diagram';

// 表のセルの一部を等幅のコードにし(em.code)、全部の列にまたがる注の行を入れる(ADR 0138)
export default function define() {
  return diagram({theme: 'blue', title: 'acme の設定の手順'}).add(
    table(
      [{label: 'すること'}, {label: 'コマンド', flex: 2}, {label: 'OK の目安', mono: true}],
      [
        ['版を見る', {text: [em.code('acme --version'), ' を打つ']}, 'acme 2.1.0'],
        ['設定を書く', {text: ['', em.code('~/.acme/config.toml'), ' に名前を書く']}, 'name = "demo"'],
        {note: ['ここから先は ', em.code('pwsh'), ' を開き直してから打つ']},
        ['ログインする', {text: [em.code('acme login'), ' で、ブラウザが開く']}, 'Logged in'],
      ],
      {rowHeader: true},
    ),
  );
}
