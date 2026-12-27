# ADR 0139 のレビュー(Opus、3 回目)

対象: docs/adr/0139-edge-mono-font.md(a6e136f2 に `origin/main` b3bd0aea をマージした版)。main には ADR 0137 の PR #704・#705・#706 と
ADR 0138 の PR #703 が入った。ADR は #705 のマージの前に書かれたので、#705 への言及・edge と Node の画素の比べ・ターミナルの除き方を
今の main で照らした。2 回目の Major 2 つ(等幅の高さ、#705 の型での除き方)は直した後にまだ見られていなかった。

MCP は `cuzic/svg-diagram-mcp-plugin` の `origin/main` 520ff3f を fetch して `git show` で読んだ(手元の作業ツリーは別の古い枝なので
使っていない)。520ff3f は ADR の基点と同じで、MCP の main はその後に動いていない(開いている PR は #44・#40。#44 は `wrangler.jsonc` の
`limits` を変えるが、D5 が変える `rules` とはぶつからない)。

## 走らせたこと

- `git fetch origin && git merge --no-edit origin/main`(ぶつかり無し)。`node --test test/spec-edge.test.ts test/spec-terminal.test.ts`: 50 件すべて通る。
- 上流の `liberation-fonts-ttf-2.1.5` の Mono(Regular 319,508 B・Bold 307,996 B)と、CI と同じ sha256(dff723ba…)の Noto Sans JP で、
  harfbuzzjs 1.6.3 を使い次を測った(リポジトリの外のスクリプト)。
  - 高さの丸め(8〜72px): Liberation Mono は和を 1 度丸めると 21・25〜28・32・34・51・55〜58・62・64px で、ascent と descent を
    別に丸める Node と 1px 違う(Regular・Bold とも)。21px は Node 23(17 + 6)、和を丸めると 24。2 回目の M1 の直しは正しい。
    Noto Sans JP は 8・10・15・16・19・23・26・28・30・41px など 20 の大きさで違う(ADR の「10・15・16・19・23」は一部だけ)。
  - D3 のとおりに作った edge のエンジンの試作(等幅の字の続きはまとめて、合字を切って形作り。無い字は 1 字ずつ Noto Sans JP、
    どちらにも無い字は等幅の .notdef。等幅の高さは別に丸める)を、Node の `textBox`・`measureWithFonts`(`fonts` に同じ 2 つを渡す)
    と比べた。6 つの文字列(`acme --version`・`ログイン。`・`a -> b != c`・`ls −la ─┤`・`Ωмир…→`・半角カナと漢字)× mono/sans ×
    400/700 × 9〜40px の 768 通りで、幅はすべて一致、等幅の高さもすべて一致した(sans の高さの違いは D3 で残すと決めたもの)。
  - 14px の `acme --version` は Node 117.62px(ADR のとおり)。`ログイン。` は等幅で 70.00px(1 字ずつ)、sans で 69.16px(字詰め)。
  - 字の有無: CI の Noto Sans JP は **U+2212 を持つ**(字形 575、送り 555)。Liberation Mono に有り Noto Sans JP に無い字は 1,708 字
    (`Ą` U+0104 から始まるラテン拡張など)。
- `test/spec-edge.test.ts:246` の除き方は今も型(`type !== 'terminal'`)で、入ったのは PR #705(97e51672)。カタログで等幅の文字を
  持つ例はターミナルだけ(表の例に `mono`・`{code}` は無い)。`realEngine` を使う試しは今 35 ファイル。PR #705 の
  「940・827 で 1 行、728 で折れる」は `spec-terminal.test.ts:157` の `realEngine` の試しで、比例幅の数のまま。

## 2 回目の指摘が直ったか

| 指摘 | 判定 | 見たこと |
| --- | --- | --- |
| M1 等幅の高さが 21px などで 1px 違う | 直った | 上の試作で 9〜40px の等幅の高さがすべて Node と一致。大きさの一覧は足りない(下の m3) |
| M2 PR #705 は型でターミナルを除く | 直った | 今の main でも型で除いている(`test/spec-edge.test.ts:244-246`)。D6 の「カタログの例だけに狭め、比べた数を確かめる」はこれに当たる |
| m1〜m6・n1〜n3 | 直った | m5 の直しの例(U+2212)だけが誤り(下の M1) |

## 指摘

| # | 重さ | 指摘 | 根拠 | 直し |
| --- | --- | --- | --- | --- |
| M1 | Major | D3 の `covers` の理由と確かめ方の「sans の U+2212 は『無い』」は誤り。CI が固定する Noto Sans JP(sha256 dff723ba…)は U+2212 を持つので、書いたとおりの試しは落ちる(実装者は試しを消すか、決まりを疑うことになる)。2 回目の m5・m6 は `test/helpers/text-engine.ts:9` の注(「Noto Sans JP が持たない U+2212」)をそのまま信じていた | harfbuzzjs: `collectUnicodes` に 0x2212 があり、形作りで字形 575・送り 555 | 例を `Ą`(U+0104)に替えた(D3・確かめ方)。`text-engine.ts` の注を実装の PR で直すと書いた |
| m1 | Minor | 基点が 8c73e600 のまま、D8 の (0)「PR #705 のマージ」が済んでいない書き方 | `origin/main` b3bd0aea に #705・#706 が入った | 基点を b3bd0aea に、(0) を「済み」にした |
| m2 | Minor | D6 の「`realEngine` を使う試し(34 ファイル)」は今 35(#705 の `spec-terminal.test.ts`) | `grep -rl realEngine test` | 数を直した |
| m3 | Minor | 1px 違う大きさの一覧が一部だけ。決めてほしいこと 7(sans の丸め)の重さが小さく見える(26・28・30px も違う) | 上の 8〜72px の測り | D3 と決めてほしいこと 7 に一覧を足した。推奨は変えない |
| n1 | Nit | 背景の MCP の道具に `export_deck_pptx`(デッキの PowerPoint)が無い | MCP の README | 足した |
| n2 | Nit | MCP の手元の作業ツリーは古い枝(7e28c8d)。数字は `origin/main` 520ff3f から読んだもので正しい | | 直しは要らない |

Blocker 0・Major 1・Minor 3・Nit 2。

## 推奨の変更

無い。9 つの「決めてほしいこと」の推奨はそのまま。7(sans の丸めはそろえない)は、違う大きさが思ったより多い(20 の大きさ)ことを
書き足したが、等幅を使わない図の高さを変える話なので、この ADR で扱わない判断は変わらない。
