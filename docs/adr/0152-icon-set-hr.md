# ADR 0152: 人・気持ち・働き方の絵記号を、用途別のセット `hr` として入れられるようにする(`icons add-set hr`)

- 状態: 実装済み(U1。2026-12-31)。決定(2026-12-31。オーナーが「オーナーに決めてほしいこと」の 1〜5 をすべて推奨どおりに決定。疲れの記号は (e) `sleep`)
- レビュー: Opus 1 回目(`0152-opus-review-round1.md`。収束。Blocker 0・Major 0・Minor 4・nit 2)、2 回目(`0152-opus-review-round2.md`。収束。Minor 1・nit 3)。下の「レビューで直したこと」
- 日付: 2026-12-31
- 基点: `origin/main`(eaac76f9。ADR 0150 U1 の PR #773 のマージの後)
- 関連: `lib/icon-sets.ts`(`ICON_SETS`・`setArgs`)、`lib/icon-install.ts`(`addIcons`・`addSet`・`resolveSpecs`・`noticeText`・`setMainSet`)、`lib/icon-store.ts`(`PERMISSIVE`・`glyphFromBody`)、
  `manage-icons.ts`(`icons` の CLI)、`lib/icons.ts`(`EMOJIS`・`emojiIcons`)、`lib/icons-bundled.ts`(同梱の 14 個)・`lib/icon-gate.ts`、`lib/icon-registry.ts`(`icon.has`)、`lib/icon-svg.ts`(`iconSvg`)、
  `lib/pptx/icon-shape.ts`(`iconPaths`・`iconShapesXml`)・`lib/pptx/box-band.ts`、`lib/spec-icon.ts`(`iconField`)、`lib/comic/character.ts`(`EXPRESSIONS`)、
  `test/icon-install.test.ts`、`test/icons.test.ts`、`skills/svg-diagram/references/icons.md`、ADR 0096 D2(同梱のアイコン)
- 例の名前はこの ADR のための中立なもの

## 背景

文書の図を作る利用者から、人と働き方の話題(気持ち・成長・キャリア・燃え尽き・対話と 1on1・評価・報酬・退職・チーム・感謝)の絵記号を、
`icons add-set hr` のような 1 行で入れたい、という依頼があった。あわせて、今あるもので近いことができるなら知りたい、とのこと。
(以前に送られた絵柄の希望はこの ADR の手元に無いので、上の話題の一覧から設計した。)

### 今あるもの(コードで確かめた)

**仕組み**

| 部品 | 場所 | 中身 |
| --- | --- | --- |
| プロジェクトのアイコン | `svg-diagram.icons.json`(`manage-icons.ts`・`lib/icon-install.ts`) | `icons add mdi:key-variant=key` で Iconify から取り、`d`(塗りのパス 1 本)か `body` で持つ。出典・ライセンス・作者を 1 つずつ記録し、`icons notice` で Markdown に出す |
| ライセンスの関所 | `lib/icon-store.ts` の `PERMISSIVE`(MIT・ISC・Apache-2.0・CC0-1.0・0BSD・Unlicense・BSD-2/3-Clause)、`resolveSpecs` | ほかのライセンスのセットは `--allow-license` が無いと断る |
| 用途別のセット | `lib/icon-sets.ts` の `ICON_SETS`(`accounting` 61 個・`office` 52 個・`infra` 50 個。すべて mdi)、`addSet` | **`icons add-set <名前>` と `icons sets` はもうある**。足りないのは `hr` のセットの中身だけ。すでに入っている名前は上書きしない |
| 探す | `icons find <英単語> --png sheet.png`(`lib/icon-find.ts`)、`icons search` | 主セットを先頭に、ライセンスの合う候補を絵つきで出す |
| 同梱のアイコン | `lib/icons-bundled.ts`(ADR 0096 D2) | このリポジトリが描いた線画 14 個(24 の格子、線幅 2、端は丸、`<path>` だけ)。ライセンスはリポジトリと同じ MIT。**JSON spec(MCP)で使えるのはこの 14 個だけ**(`lib/spec-icon.ts` の `iconField` が enum) |
| 絵文字 | `lib/icons.ts` の `EMOJIS`(`icon.emoji('smile')`) | 文の中に置く文字。見た目は見る側の絵文字のフォント次第 |
| PPTX | `lib/pptx/icon-shape.ts` の `iconPaths`・`iconShapesXml` | `d` のアイコンと、`<path>` だけの `body` は編集できるフリーフォームになる。それ以外(`<g>`・`<circle>`・固有の色)は帯ごと絵になり、CLI が警告する |
| 人物の表情 | `lib/comic/character.ts` の `EXPRESSIONS` | `comic()` の人物の表情 8 種(`neutral`・`smile`・`laugh`・`surprise`・`worry`・`angry`・`think`・`sad`)。箱のアイコンには使えない |

**話題ごとに、今入れずに使えるもの・`add-set` で入るもの**

| 話題 | 同梱(入れずに使える) | 今のセット(`add-set`) | 絵文字(`icon.emoji`) |
| --- | --- | --- | --- |
| 気持ち(喜び・疲れ) | — | — | `smile` 😀・`sad` 😢・`sleepy` 😴・`sweat` 😅・`thinking` 🤔・`angry` 😠 |
| 成長 | — | `office`/`accounting` の `chart-line` | `growth` 📈 |
| キャリア | — | `office`/`accounting` の `person-tie` | `ladder` 🪜 |
| 燃え尽き(電池) | `dial`(計器) | — | `fire` 🔥 |
| 対話・1on1 | — | `office` の `chat` | `speech` 💬 |
| 評価 | `gate`(関門) | `office` の `star`・`check`、`accounting` の `audit`・`approval` | `thumbsup` 👍 |
| 報酬 | — | `office` の `gift`、`accounting` の `hand-coin`・`cash` | `money` 💰 |
| 扉(退職) | — | — | — |
| チーム | `person` | `office`/`accounting` の `team`・`person` | `people` 👥 |
| 感謝 | — | `office` の `handshake` | `pray` 🙏・`clap` 👏・`handshake` 🤝 |

つまり、気持ちの顔・電池・扉・芽・トロフィーのパスのアイコンは、どのセットにも同梱にも無い。今でも `icons add mdi:battery-10=burnout …` と 1 つずつ書けば入るが、
名前と id を選ぶ手間が利用者に残る。

### 試し(spike。リポジトリの外の作業用のディレクトリで、CLI を本物の Iconify に向けて動かした)

- Iconify の mdi の一覧(`/collection?prefix=mdi`)と本体(`/mdi.json?icons=…`)で、下の D1 の 33 個の id がすべてあり、本体がどれも `<path>` 1 本であることを確かめた。mdi に「疲れた顔」(`emoticon-tired` など)は無い。
- そのうち今のセットに無い 29 個(と比べ用の 3 個)を `icons add` で入れると、32 個とも `d`(塗りのパス 1 本)の glyph になった(`glyphFromBody`)。
- 入れた mdi のアイコン 4 個を 1 行の箱に置いて `pptx` に書き出すと、4 個ともフリーフォーム(`<a:custGeom>` 4 つ、絵 0)になった。
- 比べるため、線画のセット tabler(MIT)の候補 24 個の本体を取り、うち 12 個を入れた。tabler は同梱と同じ線画(線幅 2、端は丸)だが、本体の 24 個のうち 10 個(`mood-happy`・`clipboard-check`・`gift`・`heart-handshake`・`briefcase` など)が `<g>` で包まれていた。
  入れた 12 個では 3 個(`mood-happy`・`clipboard-check`・`heart-handshake`)がそうで、そのアイコンが 1 つでも入った帯は PPTX で絵になり、警告が出た(`icon "…" cannot be drawn as PowerPoint shapes … the band is placed as a picture`)。主セットが mdi の所に tabler を入れると、絵柄がそろわない警告も出た。
- 今の 3 つのセットで、同じ短い名前が別の id を指すことは無かった(134 個の名前、食い違い 0)。
- mdi の絵柄: 気持ちの顔(`emoticon-*-outline`)・電池・芽・トロフィー・チームは、今のセットと同じ太さの線に見える。`door-open`(中を塗った扉)・`stairs-up`(塗った階段と矢印)・`account-voice`(塗った人物)は塗りの形で、
  ほかより濃い(今のセットにも `bank`・`coins` などの塗りの形はある)。`exit-run` は非常口の「走って出る人」の形。

## 決定

### D1: `ICON_SETS` に `hr` を足す

`lib/icon-sets.ts` の `ICON_SETS` に、次の 1 つを足す(案。グリフの出どころはオーナーの決定 1、疲れの記号の名前は決定 2、数と `person` は決定 3)。今の 3 つのセットと同じく、すべて mdi(Apache-2.0)。
名前は図のソースで使う短い名前。**今のセットにある名前は、同じ id にする**(`team`・`person`・`chat`・`star`・`gift`・`handshake`・`hand-coin`)。

| 話題 | 名前 = Iconify の id |
| --- | --- |
| 気持ち | `joy` = `mdi:emoticon-happy-outline`、`excited` = `mdi:emoticon-excited-outline`、`neutral` = `mdi:emoticon-neutral-outline`、`worry` = `mdi:emoticon-confused-outline`、`sad` = `mdi:emoticon-sad-outline`、`sleep` = `mdi:sleep`(Zzz。名前は決定 2。(a) なら `tired`) |
| 成長 | `growth` = `mdi:sprout-outline`、`trend-up` = `mdi:trending-up` |
| キャリア | `career` = `mdi:stairs-up`、`ladder` = `mdi:ladder`、`briefcase` = `mdi:briefcase-outline` |
| 燃え尽き(電池) | `burnout` = `mdi:battery-10`、`battery-empty` = `mdi:battery-outline`、`recharge` = `mdi:battery-charging-outline`、`energy` = `mdi:battery-high` |
| 対話・1on1 | `dialogue` = `mdi:forum-outline`、`one-on-one` = `mdi:comment-account-outline`、`voice` = `mdi:account-voice`、`chat` = `mdi:chat-outline` |
| 評価 | `evaluation` = `mdi:clipboard-check-outline`、`review` = `mdi:clipboard-account-outline`、`star` = `mdi:star-outline` |
| 報酬 | `reward` = `mdi:trophy-outline`、`medal` = `mdi:medal-outline`、`gift` = `mdi:gift-outline`、`hand-coin` = `mdi:hand-coin-outline` |
| 扉(退職) | `door` = `mdi:door-open`、`exit` = `mdi:exit-run` |
| チーム | `team` = `mdi:account-group-outline`、`person` = `mdi:account-outline`、`handshake` = `mdi:handshake-outline` |
| 感謝 | `thanks` = `mdi:hand-heart-outline`、`heart` = `mdi:heart-outline` |

- `description`: 「人・気持ち・働き方(気持ちの顔、成長、キャリア、電池、対話、評価、報酬、扉、チーム、感謝など)」。
- 入れ方・ライセンス・出典の扱いは今の `addSet` のまま(`addIcons` を通る)。新しいコードは足さない。
- ライセンス: リポジトリに入るのは id と短い名前だけで、mdi の形は利用者が `icons add-set` のときに Iconify から取る(このリポジトリの MIT には影響しない)。
  関所(`resolveSpecs`)は Iconify が出すセット単位のライセンス(mdi は `Apache-2.0`、作者 Pictogrammers)で見て、アイコンごとには見ない。mdi の LICENSE(題は「Pictogrammers Free License」)は
  アイコンの大半を Apache 2.0 としつつ「ほかのアイコンはそれぞれのライセンス」と但し書きするが、今の 3 つのセットも同じ前提に立っており、D1 の人物・気持ち・電池などの一般の絵柄はこの但し書きに当たらないと見る。
  `icons notice`(`noticeText`)が出すのは、セットごとの 1 行(作者・ライセンスの名前・URL と名前の一覧)で、ライセンスの写しそのものは出さない。
  図(SVG・PPTX)に入った形を配る利用者が写しを添える扱いは、今のセットと同じで、新しい義務は足さない。
- 同梱の名前との重なり: `person` は同梱のアイコン(線画)と同じ名前なので、まだ `person` の無いプロジェクトに `hr` を入れると、`addIcons` が今のとおり警告を 1 行出す
  (「person は svg-diagram が同梱するアイコンの名前。TS の図ではこのプロジェクトの person が同梱のものの代わりに描かれる(JSON spec の icon は同梱のまま)」)。
  以後、TS の図の `person` は mdi の形(同梱の線画とは絵柄が違う)になる。`office`・`accounting` も同じ(`person`・`mail`・`calendar` など)で、作りはそろっている。残すかはオーナーの決定 3。

### D2: 描画の 3 経路

- 変えない。mdi のアイコンは `d` の glyph として入り、SVG は `iconSvg` の `<path d … fill>`、HTML は SVG の重ね、PPTX は `iconShapesXml` の塗りのフリーフォームになる(試しのとおり)。
- 色は置かれた所のトーンに従い、暗い見た目と `appearance: 'auto'` にも従う(今のプロジェクトのアイコンと同じ)。

### D3: 検査

- 足さない。アイコンは今の検査(`icon` の名前が入っていなければ入れ方つきの throw、PPTX で写せないときの警告)のまま。

### D4: CLI・文書

- `manage-icons.ts`: 先頭のコメントと `usage` の `<accounting|office|infra>` に `hr` を足す。`icons sets` は `ICON_SETS` を読むので、そのまま `hr` を出す。
- README の「用途別セット」の段落と、その上のコマンド例のコメント(「用途別のおすすめセット(accounting / office / infra)」)に `hr` を足す。段落には、数、塗りの形のもの(`door`・`career`・`voice`)、
  `exit` は非常口の形であること、`person` が同梱の線画の `person` を隠すこと(警告が出る)、疲れの記号の形(`sleep` は顔ではなく Zzz の形。決定 2 で (a) を選んだときは「`tired` は顔ではなく Zzz の形」とし、この 1 句を U1 の受け入れ条件にする)を書く。`skills/svg-diagram/references/icons.md` の手順 4 に
  「人・気持ち・働き方の図なら `icons add-set hr`」を足す。
- JSON spec(MCP)で使えるのは今までどおり同梱の 14 個だけ、と README・`icons.md` に書いてあるので変えない(決定 4)。

## 実装の順

- U1: D1・D4。テスト(`test/icon-install.test.ts`。通信せず、今の `fetchFake` を使う。フォントに頼らない):
  - `ICON_SETS.hr` があり、10 の話題を表す 12 の名前(`joy`・`sleep`(決定 2 で (a) なら `tired`)・`growth`・`career`・`burnout`・`dialogue`・`one-on-one`・`evaluation`・`reward`・`door`・`team`・`thanks`)をすべて持つ。
  - 今のテスト(すべての id が `mdi:`、名前が `ICON_NAME_RE` に合う)が `hr` にも効く。
  - 新しい約束: すべてのセットをまたいで、同じ短い名前は同じ id を指す(今は食い違い 0。`hr` を足しても 0)。逆向きの「同じ id を別の名前で持つ」は許す(例: `hr` の `evaluation` と `accounting` の `audit` が同じ `mdi:clipboard-check-outline`。
    `person`・`team` と `infra` の `user`・`users` なども)。テストの名前とコメントに、名前 → id の向きだけを縛ることを書く(後で「id も一意」と読み違えないため)。
  - 同梱の名前の警告: 空のディレクトリに `addSet('hr', {fetch: fetchFake})` をかけると、戻り値の `warnings` の同梱の名前の警告が `person` の 1 行だけ。`office` を入れた後の `hr` では出ない(`person` が `kept`)。
  - `addSet('hr', {fetch: fetchFake})` がすべてを入れ、主セットが `mdi`、`noticeText` に mdi の行が出る。`office` を入れた後に `hr` を入れると、共通の名前(`team` など)は `kept` に入る。
  - id が Iconify に本当にあることは、通信するのでテストにしない。PR 本文に、`icons add-set hr` を本物の Iconify に向けて動かした出力(新しく入る 26〜33 個。今のセットを入れていれば共通の名前は `kept`。飛ばした名前 0、`person` を入れたときは同梱の名前を隠す警告が 1 行)を貼る。

## 見送ったこと

- 新しい CLI の引数や仕組み: `add-set` はもうある。セットの中身を足すだけにする。
- 絵文字の追加(🔋・🚪・🌱・🏆・🎁 など): パスのアイコンで足りる。絵文字は見る側のフォントで見た目が変わる。要るなら `EMOJIS` に足すのは小さい(決定 5)。
- 気持ちの顔を `comic()` の表情と共通にすること: `comic()` の顔は人物の頭の一部で、箱のアイコンの 24 の格子に収まる形ではない。
- 線画のセット(tabler・lucide)の `<g>` を入れるときに平らにすること: 決定 1 で (b) を選ぶときだけ要る。

## オーナーに決めてほしいこと

1. **グリフの出どころ** — 案: (a) mdi から選んだセット(D1。Apache-2.0、出典は `icons notice`)、(b) 線画のセット tabler(MIT)から選んだセット、
   (c) このリポジトリで描き起こして同梱する(ADR 0096 D2 の 14 個と同じ作り。MIT)。
   推奨: (a)。依頼の書き方(`icons add-set hr`)がそのまま動き、足すのは `lib/icon-sets.ts` の表だけで、今の 3 つのセットと絵柄がそろい、33 個とも `<path>` 1 本で、PPTX でフリーフォームになる。
   (b) は同梱の線画と絵柄がそろい、`mood-empty`(疲れた顔に近い)もあるが、試しで候補 24 個のうち 10 個が `<g>` で包まれていて、それを含む帯は PPTX で絵になる。入れるときに `<g>` の属性を `<path>` に移す変更
   (`glyphFromBody` か `lib/pptx/icon-shape.ts`)と、`mdi:` だけを許す今のテストの変更が要り、mdi のセットと一緒に入れると絵柄がそろわない警告が出る。
   (c) は JSON spec(MCP)でも使え、PPTX も確実で、形はこのリポジトリのライセンス(MIT)に含まれて利用者が `icons notice` で別に出すものは無いが、10〜12 個を描いて見比べる手間がかかり、同梱の表と spec の enum が大きくなる(ブラウザの入口の予算は ADR 0096 D2 のとおり別)。
2. **疲れた顔** — mdi に「疲れた顔」は無い。案: (a) `tired` = `mdi:sleep`(Zzz)、(b) `tired` = `mdi:emoticon-neutral-outline`(無表情)、(c) `tired` を入れず、README で絵文字 `icon.emoji('sleepy')` 😴 を案内する、(d) `tired` だけ描き起こして同梱する、
   (e) 名前を形どおり `sleep`(= `mdi:sleep`、Zzz)にし、`tired` という名前は置かない。疲れは `burnout`(電池)か `sleep` で表す。
   推奨: (e)。`mdi:sleep` は顔ではなく Zzz の 3 文字なので、`tired` と名付けると、ほかの気持ちの名前(`joy`・`sad` は顔)と並べたときに 1 つだけ形の種類が違い、名前から形を推した利用者が描いてから気づく。
   形どおりの名前なら、README は形を 1 句書くだけで読み違えが起きない。(a) を選ぶなら、README の「`tired` は Zzz の形」の 1 句を U1 の受け入れ条件にする。(b) は `neutral` と同じ形になる。(d) は 1 個のために同梱の仕組み(spec の enum、`icons add` の隠す警告)が動く。
3. **セットの大きさ** — 案: (a) 話題ごとに近い形を足した 33 個(D1。今のセットと共通の名前 7 個を含む。`person` も入れ、同梱の線画の `person` を隠す警告が出る)、
   (b) 話題ごとに 1 つの 12 個(`joy`・`sleep`・`growth`・`career`・`burnout`・`dialogue`・`one-on-one`・`evaluation`・`reward`・`door`・`team`・`thanks`)、(c) (a) から `person` を抜いた 32 個(チームは `team` で表し、同梱の線画の `person` を残す)。
   推奨: (a)。`person` は `office`・`accounting` と同じく入れ、隠すことは警告と README で伝える(どのセットでも `person` が同じ形になる)。今のセットは 50〜61 個で、`add-set` は入っている名前を上書きしないので、多くても困らない。電池の残り(空・少し・充電・満タン)や気持ちの顔は、並べて使うときに数がそろっているほうが使いやすい。
4. **JSON spec(MCP)で使えるようにするか** — 案: (a) 使えない(TS の DSL だけ。今のセットと同じ)、(b) 決定 1 で (c) を選び、同梱にして spec の enum に足す。
   推奨: (a)。spec の `icon` は「どのプロジェクトで描いても同じ」ことを保つために同梱だけにしてある(ADR 0096 D2)。要望が spec から来たら、そのとき (b) を別の ADR で。
5. **絵文字を足すか** — 案: (a) 足りない話題の絵文字(電池 🔋、扉 🚪、芽 🌱、トロフィー 🏆、贈り物 🎁)を `EMOJIS` に足す、(b) 足さない。
   推奨: (b)。依頼はパスのアイコンのセットで、D1 で話題はすべて埋まる。足すときは `test/icons.test.ts` が見る `EMOJI_RE` と絵文字のフォントの範囲に入るかを確かめる(5 つとも U+1F300〜U+1FAFF の中)。

## レビューで直したこと

| 指摘 | 直したこと |
| --- | --- |
| m1 | D1: `person` は同梱の名前と同じで、入れると警告が出て TS の図の `person` が mdi の形になること(今のセットと同じ)を書いた。D4 の README にも足し、U1 の PR 本文の出力に警告の 1 行を入れた。決定 3 に `person` を抜く (c) を足した(推奨は (a) のまま) |
| m2 | D1: ライセンスの節を足した(リポジトリには id と名前だけ、関所はセット単位、mdi の LICENSE の但し書きの読み、配るときの表示は今と同じ `icons notice`)。決定 1 の (c) の「ライセンスの表示も要らない」を直した |
| m3 | 決定 2 に (e)(名前を形どおり `sleep` にし、`tired` は置かない)を足し、推奨を (e) にした。D1 の表の名前を `sleep` にした。(a) を選ぶときは README の 1 句を U1 の受け入れ条件にする |
| m4 | U1: 名前 → id の向きだけを縛り、同じ id の別名(`evaluation` と `audit`)は許すことをテストの意図に書いた。D4 に README のコマンド例のコメントを足した |
| n1 | 背景: `stairs-up`・`account-voice` も塗りの形と書いた。README に書く塗りの形にも足した |
| n2 | 背景と D4: `exit` は非常口の形と書き、README にも書くことにした |
| 2 回目 m1 | D1: `icons notice` が出すのはセットごとの 1 行(作者・ライセンスの名前・URL)で、写しは出さないこと、写しを添える扱いは今と同じことを書き分けた |
| 2 回目 n1 | U1: 同じ id の別名は例として書き、`person`・`team` と `infra` の `user`・`users` も挙げた |
| 2 回目 n2 | D1: `person` は「mdi の形(同梱の線画とは絵柄が違う)」にした |
| 2 回目 n3 | U1: `person` の警告を `fetchFake` のテストで見る(空のディレクトリで 1 行、`office` の後では出ない) |
