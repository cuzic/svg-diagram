# PR #776 review (Opus, round 1)

Blocker 0 / Major 0 / Minor 1 / Nit 1

対象: base `origin/main` @ `b1f96725` … head `feat/icon-set-hr` @ `67e1dc17`(ADR 0152 U1: 用途別のアイコンのセット `hr`。仕様は `docs/adr/0152-icon-set-hr.md`(決定。オーナーは 1〜5 をすべて推奨どおりに決定。疲れの記号は (e) `sleep`)と `0152-opus-review-round1〜2.md`)

## 結論

D1・D4 は仕様どおりに入っている。確かめたこと:

- D1 の表: ADR の表(`tired` を除く)と `lib/icon-sets.ts` の `hr` を機械的に突き合わせ、名前 33 個・id 33 個がすべて一致した(足りない名前・余分な名前・食い違う id は 0)。`description` も D1 の文と同じ。
- Iconify: `/mdi.json?icons=…` で 33 個の id がすべてあり(`not_found` も alias も無し)、本体はどれも `<path …/>` 1 本だった。`/collections?prefix=mdi` のライセンスは `Apache-2.0`、作者は Pictogrammers。
- 名前 → id の約束: 4 つのセットの名前 160 個で、同じ名前が別の id を指すものは 0。今のセットと共通の名前は D1 のとおり 7 個(`chat`・`star`・`gift`・`hand-coin`・`team`・`person`・`handshake`)で、`infra` との共通は 0。テストのコメントにある別名の例(`accounting` の `audit` と `hr` の `evaluation`、`infra` の `user`・`users` と `person`・`team`)は、実際に同じ id だった。
- `sleep` と `tired`: `sleep` = `mdi:sleep` で、`tired` は置いていない。README・テストとも決定 2 の (e) に合う。
- `person` の警告: `lib/icon-install.ts:157` の文がテストの正規表現 `^person は svg-diagram が同梱するアイコンの名前` に合う。同梱の 14 個の名前のうち `hr` と重なるのは `person` だけ。
- CLI・文書: `manage-icons.ts` の先頭のコメントと `usage`、README のコマンド例のコメントと「用途別セット」の段落、`skills/svg-diagram/references/icons.md` の手順 4 に `hr` が入った。`add-set` / `ICON_SETS` に触れる所はほかに無い。`icons sets` は `hr` の 33 個を出す。README の段落は D4 が求める数・塗りの形(`door`・`career`・`voice`)・`exit` の形・`person` の警告・`sleep` の形をすべて書いている。
- ライセンス: mdi の LICENSE(Pictogrammers Free License)の「Icons: Apache 2.0 … All other icons are either redistributed under their respective licenses or are distributed under the Apache 2.0 license」を読んだ。D1 の 33 個に商標の絵柄は無く、ADR の読み(今のセットと同じ前提)と矛盾しない。README の「ライセンス・出典は add と同じ扱い」も変わらず正しい。
- `node --test test/icon-install.test.ts`(26 件)は通る。`tsc -p .` も通る。
- CI: 12 件すべて pass(下の「CI」)。

ただし、手で当てた変異 10 個のうち 4 個がテストを通り抜けた(m1)。PR 本文の「変異 4 個を当て、すべて落ちる」とは合わない。

## 指摘

### m1 (Minor): `hr` だけにある 26 個の id と、数の 33 を、どのテストも縛っていない

- `test/icon-install.test.ts:371-376`(話題の名前があるかだけを見る)、`test/icon-install.test.ts:396-401`(数を `ICON_SETS` から取る)
- 何が誤りか: 1 件目のテストは 12 の名前が「ある」ことだけを見る。名前 → id の約束のテストは、ほかのセットと共通の 7 個しか縛らない。`add-set hr` のテストは期待する数を `ICON_SETS['hr']` 自身から数えるので、表から 1 個消しても合ってしまう。`lib/icon-sets.ts` に次の変異を当てると、どれもテストを通った(変異のない状態と同じ件数だけ落ちる):
  - `door: 'mdi:door-open'` → `'mdi:door'`(D1 と違う id)
  - `excited` を消す(32 個になり、README の「33 個」と食い違う)
  - `joy` の id を `mdi:emoticon-sad-outline` にする(喜びが悲しい顔になる)
  - `burnout: 'mdi:battery-10'` → `'mdi:battery-high'`(燃え尽きが満タンの電池になる)

  落ちた変異: `sleep` の id を変える、`tired` を足す、`person` を消す、同梱の名前(`mail`)を足す、`team` の id を変える、`mdi:` 以外の id にする。
- 失敗の筋書き: 後で表を並べ替えたり整えたりするときに 1 行を消したり、似た id(`door` と `door-open`、`battery-10` と `battery-high`)を取り違えたりしても、CI は緑のまま。利用者は `icons add-set hr` で入った `burnout` が満タンの電池であることに図を描いてから気づき、README の「33 個」も黙って外れる。
- 直し方: 1 件目のテストに `assert.equal(Object.keys(hr.icons).length, 33)` を足し、12 の話題の名前は「ある」ではなく id まで比べる(`assert.deepEqual(Object.fromEntries(names.map(n => [n, hr.icons[n]])), {joy: 'mdi:emoticon-happy-outline', sleep: 'mdi:sleep', …})`)。表全体を写すのが重ければ、少なくとも数と 12 個の id で上の 4 個のうち 3 個は落ちる(`door`・`joy`・`burnout` が 12 個に入る。`excited` は数で落ちる)。PR 本文の変異の行も、当てた数と結果に合わせて直す。

### n1 (Nit): README の「入れると警告が出て」は、`person` がまだ無いときだけ

- `README.md:1690`
- 何が誤りか: `addIcons` は新しく入れた名前だけを見て警告する。`office` や `accounting` を先に入れていれば `person` は `kept` になり、警告は出ない(この PR の 3 件目のテストがまさにそれを確かめている)。README の文は、いつでも警告が出るように読める。
- 失敗の筋書き: `office` を入れたプロジェクトで `add-set hr` を流した利用者が、README のとおりの警告が出ないので、`person` の形が同梱の線画のままだと思い込む(実際は `office` のときにもう mdi の形になっている)。
- 直し方: 「まだ `person` の無いプロジェクトに入れると警告が出て」とする(D1 の書き方に合わせる)。

## CI

`gh pr checks 776` は 12 件すべて pass(`test (1/3)〜(3/3)`・`golden (examples/out)`・`ooxml-xsd`・`pack`・`smoke` 6 件)。失敗のログは無い。

## 収束の判定

収束。Blocker・Major は 0。D1 の表・Iconify の id・名前 → id の約束・`person` の警告・`sleep` の扱い・文書・ライセンスの表示は、どれも仕様どおりだった。
m1 はテストの弱さで、今の表そのものは正しい。マージの前に m1 の数と 12 個の id を縛る 2〜3 行を足すことを勧める。n1 は README の 1 句。直した後の確かめは差分を見るだけで足り、もう 1 回のレビューは要らない。
