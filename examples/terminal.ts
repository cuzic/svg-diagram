// ターミナルの画面(ADR 0137)。コマンドの手順を、プロンプト・番号・右の注・OK の印・置き換える所つきで描く。
// 長いコマンドは引用符の外の空白でだけ折り、行の終わりにシェルの続きの記号(PowerShell は `)を付ける。例は架空の CLI acme。
// ビルド: svg-diagram build examples/terminal.ts --out examples/out/terminal.svg
import {diagram, slot, terminal} from 'svg-diagram';

export default function define() {
  return diagram({theme: 'blue', title: 'acme を入れて設定する'}).add(terminal({
    shell: 'powershell',
    title: 'acme を入れる',
    lines: [
      {comment: '版を確かめる'},
      {cmd: 'acme --version', n: true, note: '入っているか'},
      {out: 'acme 2.1.0', ok: true},
      {cmd: ['acme config set user.name "', slot('Taro Yamada', '自分の名前'), '"'], n: true, note: '名前を設定'},
      {cmd: 'acme login --host acme.example.com --browser edge --profile training --scopes "read write" --timeout 120', n: true, note: 'ブラウザが開く'},
      {out: 'Logged in as taro', ok: true},
    ],
  }));
}
