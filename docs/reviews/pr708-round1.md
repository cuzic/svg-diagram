# PR #708 のレビュー(Opus、1 回目)

対象: `feat/edge-mono-engine` の 767a38f1(ADR 0139 D4・D6・D7)。レビューの途中で eb6dce5f が入り、B1・M1 はそこで直っていた。

## 走らせたこと

- 固定した Noto Sans JP と上流の Liberation Mono 2.1.5 で、`text-engine-hb`・`spec-edge`・`spec-terminal` の試し(58 件)と、`helpers/text-engine` を読む 66 ファイル(966 件)が通る。決まりの試し・`biome lint`・`check-package-bundles` も通る。
- CI の取り出しの手順を手元で試した(tar.gz と中の TTF の sha256 が ADR D1 と一致)。
- 変異 7 つ(借りた字を等幅の続きに混ぜる・借りない・合字を切らない・sans の `covers` に等幅を混ぜる・送りの縮尺を外す・輪郭の縮尺を外す・`realEngine` から `mono` を外す)で、どれも試しが落ちた。
- 端の字(空文字・サロゲートペア・結合文字・ZWJ・ハングル・`★✓` など)をエンジンと Node で比べた。違いは ADR D3 に書いたものだけ。
- MCP の `src/modules.d.ts` に `Feature` と `shape` の 3 つ目の引数を足した宣言でも、harfbuzzjs 1.6.3 の型でも `harfbuzzTextEngine(hb, …)` が型検査を通る。

## 指摘

| ID | 重さ | 指摘 | 直し方 | 対応 |
| --- | --- | --- | --- | --- |
| B1 | Blocker | `pnpm typecheck` が落ちる(`measure` の戻り値は `Measured \| Promise<Measured>`) | 型を絞る | eb6dce5f で直した(`measured()`) |
| M1 | Major | `WIDE` を移すときに U+F900 が U+8C48 に正規化され、範囲が広がった(フォントに無い私用領域の字が Node で 1em になる) | origin/main と同じ範囲に | eb6dce5f で `\u` の表記にした。0〜U+3FFFF で origin/main と同じ答えを確かめた |
| M2 | Major | `SVG_DIAGRAM_MONO_FONTS` が無く等幅が DejaVu Sans Mono のマシンで、足したラテンのターミナルの画素の比べが落ちる(2.3%) | 画素の比べは固定したフォントのときだけ。大きさの比べは残す | 直した。`PINNED_MONO` でないときは画素の比べから外し、比べた数もそれに合わせた。図の幅と高さの比べはすべての spec に残した |
| m1 | Minor | `WIDE` の範囲を見張る試しが無い | 端の字の試し | 足した(`U+F900`・`U+FAFF` は真、`U+D7A4`・`U+E000`・`U+FB00` は偽) |
| m2 | Minor | 「pptx/edge」の試しが入口を通らない | `renderPptxEdge` で比べる | 直した。`renderPptxEdge(spec, realEngine())` の slide の XML を Node の測りの plan と比べる。sans で測ると違うことも確かめる |
| m3 | Minor | README の「Node と同じ」が言い過ぎ | D3 の違いを書く | 直した(等幅の幅と輪郭は同じ、sans の高さの丸めと無い字の幅は違いうる) |
| n1 | Nit | 可変フォントの `wght` を当てない | 注に書く | `EngineFonts` と README に「太さごとの静的なファイル」と書いた |
| n2 | Nit | 太さの境目 600 を試していない | 600 を足す | 幅の試しに 600 を足した |

Blocker 1・Major 2・Minor 3・Nit 2。
