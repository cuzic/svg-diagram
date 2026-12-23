# ADR 0139 のレビュー(Opus、2 回目)

対象: docs/adr/0139-edge-mono-font.md(直した版、未コミット。worktree の HEAD は `origin/main` 8c73e600)。読むだけのレビュー。照らしたもの: core の
`lib/font-metrics.ts`(`measureText`・`fallbackFonts`・`measureWithFonts`・`textBox`・`outlineFontFromFiles`)・`lib/emoji-edge.ts`・
`lib/spec-edge-core.ts`・`lib/pptx-edge-core.ts`・`lib/raster.ts`(`prepareResvgFonts`)・`lib/tokens.ts`(`canvasRoles`)・`lib/spec-kit.ts`・
`test/helpers/text-engine.ts`・`test/spec-edge.test.ts`・`.github/workflows/test.yml`・`test/pure-*.test.ts`・`test/core-purity.test.ts`・
`scripts/bundle-size.ts`・`scripts/check-package-bundles.ts`、MCP の clone(520ff3f)の `src/engine.ts`・`scripts/node-engine.ts`・`src/modules.d.ts`・
`wrangler.jsonc`・README・`fonts/LICENSE`、PR #705 の差分(OPEN、b7843bca)。上流の `liberation-fonts-ttf-2.1.5.tar.gz` を取り、Debian の
`fonts-liberation` 2.1.5-3build1 のファイルと harfbuzzjs で比べた。高さの丸めは 8〜48px を全部測った。

## 1 回目の指摘が直ったか

| 指摘 | 判定 | 見たこと |
| --- | --- | --- |
| M1 借りた字を 1 字ずつ | 直った | D3 の幅の項が `measureText`(`lib/font-metrics.ts:123-136`)と同じ。確かめ方に `ログイン。` と変異「まとめて測る」がある |
| M2 MCP のエンジンは 2 つ | 直った | 背景・D4・D5・決めてほしいこと 8 |
| M3 `harfbuzzTextEngine` の形 | ほぼ直った | (a)(c)(d) は直った。(b) の合字を切る並び `['-liga','-calt','-dlig']` をどこに置くかが書かれていない(下の m3) |
| M4 同梱するバイト列を試す | 直った | D6 の `SVG_DIAGRAM_MONO_FONTS`。`rasterizeWithResvg(…, {fonts: JA_FONTS})` が `prepareResvgFonts` で `specs.mono` を使う(`lib/raster.ts:122`)ので、Node の側の絵も同じファイルで描かれる。ただしバイト列の数字は上流のものでない(下の m1) |
| M5 カタログの例は外したまま | 直ったが穴あり | PR #705 の除き方が型で絞るので、足すラテンだけのターミナルも外れる(下の M2) |
| M6 `realEngine` の試しを流し直す | 直った | D6 の 3 つ目 |
| m1 予約フォント名・著作権 | 直った | |
| m2 絵文字の借り方 | 直った | |
| m3 高さの丸め | **直っていない(数字が誤り)** | 下の M1。1 回目のレビューの「Liberation Mono では 10〜24px で同じ」「Noto Sans JP は 10・15・16px」も誤りだった |
| m4 PPTX の道と README | 一部 | 背景に入口はある。README の 47 行目(フォントのライセンス)と、確かめ方の edge の PPTX の試しが無い(下の m4) |
| m5 PR #705 のマージが先 | 直った | D8 (0) |
| m6 決まりの試し | 一部・誤りあり | 下の m2 |
| m7 決めてほしいこと | 直った | 2・7・8 |
| n1・n3・n4・n5 | 直った | |
| n2 送りの記述 | 一部 | `dlig` は直ったが、38 行目「全部の字の送りが 1229」は残っている(結合の記号は 0)。下の n1 |

Blocker は無し。

## 新しい指摘

| ID | 重さ | 指摘 | 根拠 | 直し方 | 対応 |
| --- | --- | --- | --- | --- | --- |
| M1 | Major | D3「等幅では Liberation Mono で 10〜24px のどれも Node と同じ答えになる」は誤り。和を 1 度丸める形(今のエンジン)と、ascent・descent を別に丸めて足す形(Node `measureWithFonts`)は、Liberation Mono で **21・25・26・27・28・32・34px** で 1px 違う(21px: 17.48→17 と 6.31→6 で 23、和 23.79→24)。21px の等幅は出せる: spec の `canvas.minText` は 14〜24 の任意の数(`lib/spec-kit.ts:11`)で、`canvasRoles` が body を `round(14 × s)` にする(`lib/tokens.ts:390-391`)。minText 21 なら s = 1.5 で body 21 となり、ターミナルと表の等幅はこの大きさで測る。すると行の高さが edge と Node で違い、図の高さが Node と合わない(この ADR の目的に反する)。また sans の「10・15・16px」も足りない。Noto Sans JP は 10〜24px で **10・15・16・19・23px** が違う(1 回目のレビューの数字をそのまま写した誤り) | harfbuzzjs で 8〜48px を測った(Liberation Mono upem 2048・asc 1705・desc −615。Noto Sans JP upem 1000・1160・−288)。`lib/font-metrics.ts:188`、MCP `src/engine.ts:32` | 等幅は Node と同じく ascent・descent を別に丸めて足す、と D3 に書く(sans は今の形のまま、で「mono が無ければ今と同じ」は保てる)。`text-engine-hb.test.ts` に「mono の `measure` の `h` が 21px で Node と同じ」を足す。決めてほしいこと 7 の sans の px の並びを 10・15・16・19・23 に直す | |
| M2 | Major | D6「ラテンだけのターミナルの spec を `richSpecs` に足す」は、PR #705 の除き方のままでは画素の比べに入らない。PR #705 は `richSpecs().filter(x => parts[0]?.type !== 'terminal')` と **型で** 外すので、足したラテンだけのターミナルも同じく外れ、試しは何も確かめないまま通る | PR #705 `test/spec-edge.test.ts` の差分(`richSpecs().filter(…type !== 'terminal')`) | D6 に「外すのはカタログのターミナルの例だけにする(例えば `partCatalog()` から作る所でターミナルを除き、ラテンだけの spec を別に足す)」と書く。変異の試しに「ラテンだけのターミナルを等幅にせず sans で測る」を足し、それで画素の比べが落ちることを確かめる | |
| m1 | Minor | 確かめたことの数字は Debian のファイルのもので、D1 が採る上流のファイルではない。上流の `liberation-fonts-ttf-2.1.5.tar.gz` の TTF は Regular 319,508 B・Bold 307,996 B(Debian は 319,624・308,068)で、sha256 も違う(上流 Regular `f2b83c76…`、Debian `d18235f1…`)。upem・ascent・descent・2,305 字・送り {1229, 0}・GSUB `ccmp dlig subs sups` は同じだった。また上流の 2.1.5 はリリースの添付(assets)が無く、TTF の tar.gz はリリースの本文のリンク(`github.com/liberationfonts/liberation-fonts/files/7261482/…`、sha256 `7191c669…`)にしかない。CI と goldens の Node の道(apt と Docker の `fonts-liberation`)は Debian のバイト列のままなので、D1「CI の Node の道が測るフォントそのもの」は幅は正しいが、字形は試しの外では別のファイル | 上流の tar.gz と `fonts-liberation_1%3a2.1.5-3build1_all.deb` を harfbuzzjs で比べた。`.github/workflows/test.yml:105`、`scripts/golden-docker/Dockerfile:11` | 確かめたことのファイルの大きさと `--dry-run` の大きさを上流のファイルで測り直す。D1・決めてほしいこと 2 に、取る所(tar.gz の URL)と、sha256 を tar.gz と中の 2 つの TTF のどちらに付けるかを書く。D1 の「そのもの」を「同じ版・同じ測り値(バイト列は試しで固定したもの)」に直す | |
| m2 | Minor | 確かめ方の「`scripts/bundle-size.ts`(`spec/edge` の大きさ)」は誤り。`bundle-size.ts` は `lib/web.ts`(`./browser`)だけを測る。`spec/edge` に何が入るかを確かめるのは `scripts/check-package-bundles.ts` の `./spec/edge` の項(`include`・`exclude`)で、1 回目の m6 に挙げたのに抜けた。新しいモジュールが `font-metrics.ts` を引き込まないことは、ここの `exclude` に足すのが確実(`core-purity` は `node:*` を見るが、`font-metrics.js` が束に入らないことまでは見ない)。`test/pure-entries.test.ts` は例の図の決定性の試しで、新しいモジュールには関係が薄い | `scripts/bundle-size.ts:7-16`、`scripts/check-package-bundles.ts:273-277` | 確かめ方を「`check-package-bundles.ts` の `./spec/edge` の `exclude` に `font-metrics.js` を足す」に直し、`bundle-size.ts` の項は消す(または `./browser` が変わらないことと書く) | |
| m3 | Minor | 合字を切る並び `['-liga','-calt','-dlig']` の置き場が書かれていない(1 回目の M3 (b) の後半)。`text-engine-hb.ts` は `font-metrics.ts` を import しないので、書かないと並びが 2 か所に写される。また D3 の「どのフォントにも無い字は全角 1 em、ほか 0.5 em」の `WIDE`(`lib/font-metrics.ts:97`)も写しになる。G 案を退けた理由(借り方が食い違っても気づけない)は、Node と edge の 2 か所にも当てはまる | `lib/font-metrics.ts:97,101-103` | D4 に「並びと `WIDE` は `text-engine-hb.ts` に置き、`font-metrics.ts` がそれを import する(shell から core の import は許される)」と書く | |
| m4 | Minor | 1 回目 m4 の残り。(a) MCP の README は 7 行目(PowerPoint の「measured with Noto Sans JP」)と 47 行目(「Fonts are Noto Sans JP under the SIL Open Font License」)の 2 か所で、D5 の書き方は 47 行目のライセンスの行を含むか読めない。(b) 確かめ方に edge の PPTX の試しが無い。PPTX の表やターミナルの帯は輪郭にせず生の文字で書くので、`covers` の誤りや幅の違いは画素の比べでは出ない | MCP README:7,47。`lib/pptx-edge-core.ts:45-50`(輪郭にするのは絵だけ) | D5 に README の 2 か所を書く。確かめ方に「`pptx/edge` で `{code}` の表とターミナルを書き出し、箱の幅が Node の `pptx` と同じ」を 1 つ足す | |
| m5 | Minor | D3「`covers` は、等幅か sans のどちらかに有れば真」は family を問わない書き方に読める。Node は sans の文字に等幅を借りない(`fallbackFonts` は emoji と sans だけ)。sans で `covers` が等幅を見ると、Noto Sans JP に無く Liberation Mono に有る字(CI の部分集合の Noto に無い U+2212 など)が「有る」になり、輪郭で .notdef の箱を黙って描く | `lib/font-metrics.ts:119-121,244`、`test/helpers/text-engine.ts:9`(U+2212 が無い) | 「family が mono のときは等幅か sans、sans のときは sans だけ」と書く。試しに「sans の U+2212 は `covers` が偽」を足す | |
| m6 | Minor | D4「`mono` が無ければ今のエンジンと同じ答え」と D3「どのフォントにも無い字は 1 em / 0.5 em」が、sans でぶつかる。今のエンジンは無い字を .notdef の送り(Noto Sans JP で 1000 = 1 em)で測る。D3 の決まりを sans にも当てると、CI の Noto に無い U+2212 は 1 em から 0.5 em に変わる。SVG では「描けない字」で止まるので見えないが、PPTX の生の文字の箱(m4)では幅が変わって出る | Noto Sans JP の .notdef の送り 1000(harfbuzzjs で測った)、`lib/pptx-edge-core.ts:45-50` | どちらにするかを D3 に書く(Node に合わせるなら「mono が無くても無い字の幅は変わる」と D4 の文を直す。今に合わせるなら「1 em / 0.5 em は等幅の行だけ」と書く) | |
| n1 | nit | 確かめたこと 38 行目「全部の字の送りが 1229」は 1 回目の n2 の後半が残っている(結合の記号は 0。上流のファイルでも `{1229, 0}`) | 上流・Debian の両方を測った | 「結合の記号の外は 1229」に直す。対応表の n1〜n5 の行も「一部」にするか、直す | |
| n2 | nit | 「+613 KiB。圧縮前の上限の 22%」は、+613 KiB が 22% と読める(22% は足した後の全体 14,684 KiB の割合。+613 KiB は 0.9%) | 確かめたこと 35 行目、決めてほしいこと 3 | 「足した後で圧縮前の上限の 22%。増えるのは 0.9%」と書く | |
| n3 | nit | D7 の「PR #705 の注を直す」は、直した後の理由を書いていない。M5 の通りカタログの例は外したままなので、注は消すのでなく「日本語の注釈の行を Node の側の resvg が太い Noto で描くため」に替わる | D7、PR #705 の `spec-edge.test.ts` の注 | D7 に替える文を書く | |
