# ADR 0152 レビュー(Opus、2 回目)

## 対象

`docs/adr/0152-icon-set-hr.md`(ブランチ `docs/adr-mark-hr-icons`、23838f6c。1 回目の指摘を直した版)。

読んだコード(基点 eaac76f9):

- セット: `lib/icon-sets.ts`(`ICON_SETS`・`setArgs`)、`lib/icon-install.ts`(`addIcons` の同梱の名前の警告と `keepExisting`・`addSet`・`noticeText`)、`lib/icon-store.ts`(`ICON_NAME_RE`)、`lib/icons-bundled.ts`(`PATHS`・`BUNDLED_ICON_NAMES`)
- CLI と文書: `manage-icons.ts`(先頭のコメント・`usage`)、README(「アイコン」の節のコマンド例と「用途別セット」の段落)、`skills/svg-diagram/references/icons.md`(手順 4)
- テスト: `test/icon-install.test.ts`(セットのテストと `fetchFake`)

試し(リポジトリの外の一時ディレクトリに基点の写しを置いた。コミットしない):

1. D1 の 33 の名前と id(疲れの記号は `sleep`)を、今の 3 つのセットと名前ごと・id ごとに突き合わせ、`ICON_NAME_RE` に通した。
2. 同梱の 14 の名前と、D1 の名前の重なりを見た。

| 測ったもの | 結果 |
| --- | --- |
| D1 の数 / 今のセットと共通の名前 / 名前が同じで id が違うもの | 33 / 7 / 0(ADR と一致)。33 とも `ICON_NAME_RE` に合う |
| 別の名前で同じ id | `evaluation` = `accounting` の `audit` のほか、`team` = `infra` の `users`、`person` = `infra` の `user`(`mdi:account-group-outline`・`mdi:account-outline`)。後の 2 つは今の `office`・`accounting` と `infra` の間にもともとある |
| 同梱の名前との重なり | `person` だけ(同梱は `person`・`robot`・`monitor`・`browser`・`mail`・`calendar`・`folder`・`file`・`clock`・`note`・`pin`・`key`・`gate`・`dial`) |
| 今のセットの数 | 61・52・50(ADR と一致) |

## 1 回目の指摘の確かめ

| 指摘 | 判定 | 確かめたこと |
| --- | --- | --- |
| m1 | 直った | 警告の文は `lib/icon-install.ts:157` と一字一句同じ。警告は `kept` を除いた後の名前にだけ出る(`:148-149` で `kept` を除いた後の `:157`)ので、「まだ `person` の無いプロジェクトに入れると 1 行」という D1 の条件も正しい。同梱と重なるのは `person` だけ(試し 2)。決定 3 の (c) も公平に書けている |
| m2 | 直った(m1 を足す) | リポジトリに入るのは id と名前だけ、関所はセット単位(`resolveSpecs`)、但し書きの読み、決定 1 の (c) の言い回しは、どれも直った。ただ「Apache-2.0 の写し」を `icons notice` が出す、と読める 1 句が新しく入った(m1) |
| m3 | 直った | D1 の表・決定 2・決定 3 の (b)・D4・U1 のどれも `sleep` にそろい、(a) を選んだときの読み替えも書いてある |
| m4 | 直った(n1 を足す) | テストの意図(名前 → id の向きだけを縛る)と、README のコマンド例のコメント(1681 行)が入った |
| n1・n2 | 直った | — |

## 結論

1 回目の 4 つの Minor と 2 つの nit は直った。D1 の名前と id は、今のセットと名前で食い違わず(試し 1)、同梱と重なる名前は `person` だけで、その警告の書き方もコードと合う。新しく入ったライセンスの節は、`icons notice` が出すものを 1 句だけ言い過ぎている(m1)。Blocker と Major は無い。

## 指摘

### m1(Minor): `icons notice` は Apache-2.0 の写しを出さない

- 節: D1(ライセンスの節の最後の文)
- 問題: D1 は「図(SVG・PPTX)に入った形を配る利用者が要る表示(Apache-2.0 の写しと出典)は、今のセットと同じく `icons notice`(作者・ライセンス・URL)で出す」と書く。`noticeText`(`lib/icon-install.ts:188-196`)が出すのは、セットごとの 1 行「`- mdi — 作者, Apache-2.0 (URL): 名前…`」で、ライセンスの本文(写し)は出さない。括弧の中の「写し」を `icons notice` が満たすと読める。
- なぜ大事か: 公開のリポジトリの ADR が、利用者の配るときの務めを道具が果たすと読める書き方をすると、利用者が写しを添えずに配る根拠にされうる。
- 直し方: 「`icons notice` は作者・ライセンスの名前・URL を出す(ライセンスの写しそのものは出さない)。配る利用者が写しを添える扱いは、今のセットと同じで、新しい義務は足さない」のように、道具が出すものと利用者の務めを分けて書く。README の「ライセンス」の行(1699 行あたり)に合わせるなら、それ以上は要らない。

### n1(nit): 同じ id の別名は `evaluation` = `audit` の 1 つだけではない

U1 は「今は `hr` の `evaluation` と `accounting` の `audit` が同じ `mdi:clipboard-check-outline`」と書くが、`hr` の `team`・`person` も `infra` の `users`・`user` と同じ id で、これは今の `office`・`accounting` と `infra` の間にもともとある(試し 1)。テストのコメントに例を 1 つだけ書くのはよいが、「今は 1 つ」と数を書くと読み違える。「例: `evaluation` と `audit`(`person` と `infra` の `user` なども)」と書く。

### n2(nit): `person` を「mdi の塗りの形」と書くと、背景の「塗りの形」と食い違う

D1 は「以後、TS の図の `person` は mdi の塗りの形になる」と書く。`mdi:account-outline` は塗りのパス 1 本だが、見た目は輪郭の線で、背景と D4 が「塗りの形」と呼ぶ `door`・`career`・`voice`(中を塗った形)とは別の意味になる。「mdi の形(同梱の線画とは絵柄が違う)」と書く。

### n3(nit): `person` の警告は、PR 本文だけでなくテストでも見られる

U1 は `person` の警告を、本物の Iconify に向けた出力として PR 本文に貼るだけにしている。警告は `addIcons` の戻り値の `warnings` に入るので、今の `fetchFake` で空のディレクトリに `addSet('hr')` をかけ、同梱の名前の警告が `person` の 1 行だけであること、`office` を入れた後の `hr` では出ないこと(`person` が `kept`)を、通信なしでテストにできる。

## オーナーの決定の推奨について

- 1(グリフの出どころ): (a) でよい。m1 の 1 句を直す。
- 2(疲れた顔): (e) でよい。名前と形が合い、README は形を 1 句書くだけで済む。`sleep` は今のセットにも同梱にも無い名前で、ほかと重ならない。
- 3(セットの大きさ): (a) でよい。`person` の隠しは `office`・`accounting` と同じ作りで、どのセットでも `person` が同じ id になる(試し 1)。(c) を選ぶ理由は、`hr` だけを入れて JSON spec と TS の図の `person` をそろえたい場合に限られ、決定 3 の書き方で読める。
- 4(JSON spec): (a) でよい。
- 5(絵文字): (b) でよい。

推奨を変えるものは無い。

## 判定

収束した(Blocker 0 / Major 0 / Minor 1 / nit 3)
