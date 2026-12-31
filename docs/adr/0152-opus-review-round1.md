# ADR 0152 レビュー(Opus、1 回目)

## 対象

`docs/adr/0152-icon-set-hr.md`(ブランチ `docs/adr-mark-hr-icons`、dbeced7d)。

読んだコード:

- セット: `lib/icon-sets.ts`(`ICON_SETS`・`setArgs`)、`lib/icon-install.ts`(`addIcons`・`addSet`・`noticeText`・`setMainSet`)、`lib/icon-store.ts`(`glyphFromBody`)、`manage-icons.ts`(先頭のコメント・`usage`・`icons sets`)
- 同梱と名前の解決: `lib/icons-bundled.ts`(`BUNDLED_ICON_NAMES`)、`lib/icon-registry.ts`(`resolveIcon`・`has`)、`lib/icons.ts`(`EMOJIS`)、`lib/spec-icon.ts`(`iconField`)
- PPTX: `lib/pptx/icon-shape.ts`(`iconPaths`・`iconPathXml`)
- 文書とテスト: README(「アイコン」の節)、`skills/svg-diagram/references/icons.md`、`test/icon-install.test.ts`

試し(リポジトリの外の一時ディレクトリ。コミットしない):

1. D1 の 33 の名前と id を、今の 3 つのセットと名前ごと・id ごとに突き合わせた(`ICON_SETS` を読むだけ)。
2. 背景の表の絵文字 16 個が `EMOJIS` にあるかを見た。
3. Iconify の `/collections?prefixes=mdi` と、D1 の 33 個(と比べ用の `emoticon-frown-outline`・`emoticon-sick-outline`)の本体を取り、`glyphFromBody` → `iconPaths`(PPTX のフリーフォームの点)に通した。
4. mdi の LICENSE(Iconify が `license.url` に出すもの)を読んだ。

| 測ったもの | 結果 |
| --- | --- |
| D1 の数 / 今のセットと共通の名前 | 33 / 7(`chat`・`star`・`gift`・`hand-coin`・`team`・`person`・`handshake`)。**7 つとも同じ id**。新しく入るのは 26(ADR と一致) |
| 別の名前で同じ id | `evaluation` = `accounting` の `audit`(`mdi:clipboard-check-outline`)の 1 つ。害は無い |
| 今のセットの数 | 61・52・50(ADR と一致) |
| 背景の表の絵文字 | 16 個ともある |
| Iconify の mdi のライセンス | `spdx: Apache-2.0`、作者 Pictogrammers。`PERMISSIVE` に入る |
| 35 個の本体 | すべて `<path fill="currentColor" d>` 1 本 → `d` の glyph。`iconPaths` が 35 個とも点にできた(フリーフォーム)。`not_found` 0 |
| mdi の LICENSE | 題は「Pictogrammers Free License」。アイコンは Apache 2.0、ただし「ほかのアイコンは、それぞれのライセンスで再配布されるか Apache 2.0」との但し書きがある |

## 結論

D1 は表を 1 つ足すだけで、入れ方・ライセンスの関所・出典の記録・PPTX の作りは、今のセットと同じ道を通る。背景の数と主張は、試しで確かめた範囲ではすべて正しい。35 個とも `<path>` 1 本で、PPTX でフリーフォームになる(試し 3。ADR の試しの 4 個より広く確かめた)。リポジトリに入るのは id と名前だけで、mdi の絵そのものは入らないので、このリポジトリのライセンス(MIT)には影響しない。Blocker と Major は無い。

## 指摘

### m1(Minor): `person` が同梱の `person` を隠す警告を、ADR が書いていない

- 節: 背景(話題の表の「チーム」に同梱の `person`)、D1、D4、U1(PR 本文に貼る出力)
- 問題: `addIcons` は、入れる名前が同梱のアイコンの名前なら警告を出す(`lib/icon-install.ts:157`、「TS の図ではこのプロジェクトの person が同梱のものの代わりに描かれる」)。D1 の `person` は同梱の `person`(線画)と同じ名前なので、`icons add-set hr` は毎回この警告を出す。以後、TS の図の `person` は mdi の塗りの形になる(JSON spec は同梱のまま)。今の `office`・`accounting` も同じ(`person`・`mail`・`calendar`・`folder`・`clock`・`note` など)なので、作りとしては揃っている。ただ、背景の表は「チーム: 同梱(入れずに使える)`person`」を勧め、U1 の期待する出力は「飛ばした名前 0」だけで、警告に触れていない。
- なぜ大事か: `hr` だけを入れた利用者は、同梱の線画の `person` で描いていた図の見た目が変わる。その理由は警告にしか出ない。
- 直し方: D1 か D4 に「`person` は同梱の名前と同じなので、入れると警告が出て、TS の図の `person` は mdi の形になる(今のセットと同じ)」と書く。README の `hr` の説明にも 1 句足す。U1 の PR 本文の出力に、この警告が 1 行出ることを入れる。外すなら、`person` を D1 から抜く(チームは `team` で足りる)を、決定 3 の選択肢に足す。

### m2(Minor): ライセンスの節が、mdi の但し書きと、利用者の表示の扱いを書いていない

- 節: D1(「すべて mdi(Apache-2.0)」)、オーナーの決定 1 の (a) と (c)
- 問題: (1) mdi の LICENSE は、アイコンの大半を Apache 2.0 としつつ「ほかのアイコンは、それぞれのライセンスで再配布される」と但し書きしている(試し 4)。`resolveSpecs` は Iconify のセット単位のライセンス(`Apache-2.0`)で関所を通すので、アイコンごとの違いは見ない。今の 3 つのセットも同じ前提に立っている。(2) Apache-2.0 は、再配布するときにライセンスの写しを渡すこと(4 条 (a))を求める。図(SVG・PPTX)に入った mdi の形を配る利用者のための道は `icons notice`(作者・ライセンス・URL)で、これも今のセットと同じ。ADR は「出典は `icons notice`」と書くだけで、これが今の扱いと同じで新しい義務は無い、とは書いていない。(3) 決定 1 の (c) の「ライセンスの表示も要らない」は、MIT も写しの表示を求めるので言い過ぎ。正しくは「このリポジトリのライセンスに含まれ、利用者が `icons notice` で別に出すものは無い」。
- なぜ大事か: 公開のリポジトリの ADR として、ライセンスの判断の根拠が残る。オーナーが (a) と (c) を比べるときの材料でもある。
- 直し方: D1 に「リポジトリには id と名前だけが入り、mdi の形は利用者が Iconify から取る。関所はセット単位のライセンス(今のセットと同じ。mdi の LICENSE の但し書きは、人物・気持ち・電池などの一般の絵柄には当たらないと見る)。配るときの表示は `icons notice`(今のセットと同じ)」と書く。決定 1 の (c) の言い回しを直す。

### m3(Minor): `tired` = `mdi:sleep` は、名前と形がずれる

- 節: D1、オーナーの決定 2
- 問題: `mdi:sleep` は Zzz の 3 文字だけの形で、顔ではない。名前 `tired` で書いた図のソースは「疲れた顔」と読めるが、描かれるのは眠りの記号。ほかの気持ちの名前(`joy`・`sad` など)は顔なので、並べたときに 1 つだけ形の種類が違う。決定 2 の選択肢に、形どおりの名前にする案が無い。
- なぜ大事か: セットの名前は、図のソースでそのまま使う(README)。名前から形を推した利用者が、並べてから気づく。
- 直し方: 決定 2 に「(e) 名前を形どおり `sleep`(Zzz)にし、`tired` という名前は置かない。疲れは `burnout`(電池)か `sleep` で表す」を足す。推奨を (a) のままにするなら、README の `hr` の説明の「`tired` は Zzz の形」を、ADR の D4 にあるとおり必ず入れる(U1 の受け入れ条件にする)。

### m4(Minor): U1 のテストと D4 の直す所が 1 つずつ足りない

- 節: U1、D4
- 問題: (1) U1 の「新しい約束: 同じ短い名前は同じ id」は良い。対になる「同じ id を別の名前で持つのは許す」(`evaluation` と `audit`)も、テストの意図に書いておかないと、後で「id も一意」と読み違えて直されうる。(2) D4 は README の「用途別セット」の段落(1690 行あたり)を挙げるが、その上のコマンド例のコメント「用途別のおすすめセット(accounting / office / infra)」(1681 行あたり)も同じ一覧で、挙がっていない。
- 直し方: U1 の約束の項目に「id の重なりは許す(今は `evaluation` = `audit` の 1 つ)」を書く。D4 に README のコマンド例のコメントを足す。

### n1(nit): 背景の「絵柄」の 1 行

`mdi:stairs-up` は線ではなく、階段を塗った形(と矢印)。`account-voice` も塗りの人物。「線の太さがそろう」は気持ちの顔・電池・芽・トロフィー・チームについて言い、階段と `voice` は `door-open` と同じく塗りの形、と書く。今のセットにも塗りの形(`bank`・`coins` など)はあるので、問題ではない。

### n2(nit): `exit` = `mdi:exit-run` の読み

非常口の「走って出る人」の形。退職の図に置くと「逃げる」と読まれうる。README で「扉の話題は `door`(扉)と `exit`(非常口の形)」と形を書けば足りる。

## オーナーの決定の推奨について

- 1(グリフの出どころ): (a) でよい。試し 3 で 35 個とも PPTX のフリーフォームになることを確かめた。(b) の `<g>` の話は試していないが、本体に `<path/>` 以外の要素(`<g>` など)が残ると `bodyPaths` が null を返し、帯ごと絵になる作り(`lib/pptx/icon-shape.ts:25-35`)とは合っている。m2 のとおり (c) の言い回しを直す。
- 2(疲れた顔): (a) でよい。ただし m3 の (e) を選択肢に足す。
- 3(セットの大きさ): (a) でよい。m1 の `person` を残すかを、この決定の中で書く。
- 4(JSON spec): (a) でよい。
- 5(絵文字): (b) でよい。5 つの符号位置の説明も正しい。

推奨を変えるものは無い。足す選択肢は 1 つ(決定 2 の (e))。

## 判定

収束した(Blocker 0 / Major 0 / Minor 4 / nit 2)
