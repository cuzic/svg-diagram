# Claude のスライドへの書き出し(ADR 0122 S1 spike)

本体ではない試作。PPTX の書き出しの結果(DrawingML)を部品に読み戻し、Slides の型のファイルを書く。

```sh
node spike/slides/run.ts --out <出力先> [--title <デッキの名前>] [--created-at <ISO の時刻>] <図の .ts>...
```

- 図 1 つが 1 枚のスライドになる(`s01`, `s02`…)。
- `<出力先>/project/deck.json`・`project/deck.css`・`project/slides/sNN.html` を書く。Slides の型から作ったアーティファクトへ、この 3 種類を `publish_files`(`as` は `project/...` のまま)で送る。
- 標準出力に、スライドごとの倍率・大きさ・24px 未満の字の警告(スライドごとに 1 つ)と、写し方ごとの数を出す。

## まだしていないこと(S2)

- svg の中の文字の輪郭化(`inline svg with <text>` の数)と、ラスタ画像のアップロード(D5)。
- デッキ(svg-diagram のデッキの json)の書き出し。いまは図を並べるだけ。
- `data-group`(1 つの形とそのラベル)。いまはグループをすべて平らにする。
- 線の頭の大きさ(`head-size`)。
- 型の上限で失敗にする検査(D7)。
