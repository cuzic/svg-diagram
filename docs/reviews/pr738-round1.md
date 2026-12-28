# PR #738 review (Opus, round 1)

対象: `feat/deck-table-heavy` @ `c3960451`(ADR 0095 D33)

## 結論

規則の形(表だけのスライドの判定、続きの数え方、割合の下限 6 枚、`tableHeavy` の schema、`DECK_RULE_IDS`・README・workflow.md・schema の更新)は ADR D33 どおり。`node --test test/deck-rules.test.ts`・`test/schema-files.test.ts`・`test/deck-sections.test.ts` と `npx tsc --noEmit -p .` は通る。

ただ、付録の判定がスライドに直接書いた `section` しか見ない。ADR 0097 D2(と README の「部・節と道しるべ」)では `section` は後ろのスライドに引き継ぐので、ふつうの書き方(付録の最初の 1 枚にだけ `section` を書く)では付録の 2 枚目以降が数えられる。警告の文は「`"appendix": true` を付ければ数えなくなる」と言うので、言われたとおりにしても警告が消えない(B1)。もう 1 つ、デッキが自動で作る表(「いまここ」の地図の表・項目の一覧の表)を、書き手の表と同じく「表だけ」に数える(M1)。converged: no(Blocker 1・Major 1)。

## 前の round

なし。

## 指摘

### B1 (Blocker): `section` の引き継ぎを見ないので、付録の 2 枚目以降が数えられる
- `lib/deck-rules.ts:302`(`const section = w?.section ?? s.section, appendix = …`)。
- 根拠: ADR 0097 D2 は「`section` のないスライドは、前のスライドの節に属する。部やコマの最初の 1 枚に書けば足りる」「表紙に `section` を書くと、その後のスライドの節になる」と決めている(道しるべの `trailsOf` も `current` を引き継ぐ。`lib/deck-sections.ts:117-122`)。この PR はスライド自身の `section` だけを見る。手で確かめた結果(`prepareDeck` してから `deckFindings(prepared, accept, written)`、実際の呼び方):
  - `sections: [main, {id: 'app', appendix: true}]`、本編の図 6 枚のあとに `{section: 'app'}` の表 1 枚と `section` の無い表 4 枚 → `slides[7] 表だけのスライドが 4 枚続く（8〜11 枚目）` と `図のスライド 10 枚のうち 4 枚（40%）が表だけ` の 2 件が出る。付録に入っているのは 7〜11 枚目なので、1 件も出ないのが正しい。
  - 付録の扉の表紙に `section: 'app'` を書き、その後に表 4 枚 → `slides[1] 表だけのスライドが 4 枚続く` が出る。
  - 警告の文(`APPENDIX_HINT`)の言うとおりに `"appendix": true` を付けても警告が消えないので、オーナーが決めた振る舞い(付録の節のスライドは数えない)を満たさない。
- さらに、テスト(`test/deck-rules.test.ts:274`)がこの誤った読み方を固定している。`[...tab(2), ...inApp(5), ...tab(1), ...fig(4)]` の `tab(1)` は `section` を持たないので、ADR 0097 では付録 `a1` の続き。期待値の「7 枚のうち 3 枚」は、引き継ぎを無視したときだけ成り立つ。
- 直し方: `lib/deck-sections.ts` の `slidePaths`(今は非公開)を export し、`deckFindings` で `const paths = slidePaths(written)` を 1 回作って、`appendix = paths[i]?.some(x => x.appendix === true) ?? false` にする(`flattenSections` の呼び出しは要らなくなる)。`written` と `deck` で `slides` の数は同じで、`section` は `written` に書いたものが正。テストは、(a) 付録の最初の 1 枚にだけ `section` を書いたデッキで出ないこと、(b) 付録の扉の表紙に `section` を書いたデッキで出ないこと、(c) 付録の後に `section: 'main'` で本編に戻ると再び数えること、を足し、274 行目は本編に戻るスライドに `section` を書く形に直す。テストは `prepareDeck` を通した `deckFindings(prepared, {}, written)` でも 1 つ回す。

### M1 (Major): デッキが作る地図・一覧の表を「表だけのスライド」に数える
- `lib/deck-rules.ts:300-303`(`judged` と `tableOnly.push`)。表を作るのは `lib/deck-sections.ts:184`・`:197`(`mapFigure` の `chapters`・`questions`)と `lib/deck-items.ts:156`(`itemTableFigure`)。
- 根拠: `prepareDeck` は `"layout": "here"` と `map` のスライドに、デッキが作った図を入れる。部が 1 つのデッキでは chevron が無く表だけになる(`spec` の `parts.length < 2`)。手で確かめた結果:
  - 部が 1 つ(中に節 2 つ)のデッキで、`{layout: 'here', section: 'c1'}` + 書き手の表 2 枚 + 図 4 枚 → `表だけのスライドが 3 枚続く（1〜3 枚目）` と `7 枚のうち 3 枚（43%）` が出る。書き手の表は 2 枚だけ。
  - `{title: '宿題の一覧', map: {items: 'q'}}` + 表 2 枚 + 図 4 枚 → 同じく 2 件出る。
  - 部が 2 つ以上なら chevron + 表なので数えない。つまり、部の数で結果が変わる。
- 書き手が要点を図にしても、目次・いまここ・宿題の一覧(ADR 0098・0110 が勧めるスライド)が警告を押し上げ、直しようが無い。`deck-title-count-mismatch` は同じ理由で「書き手が書いた図だけ」(`own = w !== undefined && ['figure', 'columns', 'cells'].some(k => k in w)`、`lib/deck-rules.ts` の同じ関数の後半)を見ている。
- 直し方: `tableOnly` は、書き手が `figure`・`columns`・`cells` を書いたスライドだけ判定し、そうでないスライド(`here`・`map` が図を作ったもの)は `null` にする(続きを切る)。ADR D33 の「表だけに数えない」の行に「デッキが作る地図・一覧の表(ADR 0098・0110)」を足す。テストは、部 1 つの `here` スライドと `map: {items}` のスライドが数えられないことを足す。`deck-same-form` も同じ数え方だが、それはこの PR の範囲外(別 Issue でよい)。

### m1 (Minor): 1 つのデッキに同じ助言の警告が 2 件出る
- `lib/deck-rules.ts:339-349`。
- 根拠: 表 3 枚 + 図 3 枚のデッキで、`slides[0] 表だけのスライドが 3 枚続く` と `図のスライド 6 枚のうち 3 枚（50%）が表だけ` が両方出る。直し方の文(「要点を図にし、全体の表は付録へ。付録の節に…」)は 2 件とも同じ。続きが 2 か所あれば 3 件になる。ADR D33 は「3 枚続くか、4 割以上のとき知らせる」とだけ書き、両方のときに何件出すかを決めていない。
- 直し方: 割合の警告が出るときは、続きの警告の文から `APPENDIX_HINT` と助言を外して場所だけにする、または続きの警告が出たときは割合の警告を出さない。どちらにするか ADR D33 に 1 行書き、テストで件数を固定する。仕様に無い判断なので、決められなければ PR 本文の Open questions に書く。

### m2 (Minor): テストの抜け
- `test/deck-rules.test.ts:262-279`。
- 根拠と直し方:
  - B1・M1 の場面(引き継ぎ・付録の扉の表紙・`here`/`map` のスライド)が無い。上に書いたテストを足す。
  - テストの表の図 `columns: ['項目', '値']`(263 行目)は `validateSpec` を通らない(表の `columns` はオブジェクト。`slides[0].figure.parts[0].columns[0] must be an object`)。`deckFindings` は検証しないので通るが、実際には描かれない形で試している。`[{label: '項目'}, {label: '値'}]` にする。
  - `accept` の `deck-table-heavy` で情報に下がること(ADR D33 の「実装」の行が書く振る舞い)のテストが無い。
  - `tableHeavy` の片方だけ(`{run: 2}` だけ、`{share: 0.3}` だけ)を書いたとき、もう片方が既定値になることのテストが無い(今のテストは両方を書く 1 件だけで、しかも「出ない」側しか見ない。`{run: 2}` で 2 枚続きが出ることを見れば、値が効くことまで確かめられる)。

### m3 (Minor): 説明の抜け(README の節の項目・workflow.md の下限)
- `README.md:79`(「部・節と道しるべ」の段): 各節の項目を `id`・`title`・`short` と並べるが、`appendix` が無い。87 行目の検査の段にだけ書いてあり、節の書き方を読む人は見つけにくい。79 行目の項目の並びに「`appendix`(付録。`deck-table-heavy` で数えない)」を足す。
- `skills/svg-diagram/references/workflow.md:26`: 「図のスライドの 4 割以上が表だけ」とあるが、図のスライドが 6 枚以上のときだけという下限が無い(README と ADR にはある)。「図のスライド 6 枚以上のうち 4 割以上」に揃える。
- MCP プラグインの `render_deck` の説明にデッキの項目(`tableHeavy`・節の `appendix`)を並べる箇所があるかは、手元のプラグインの checkout が古く確かめられなかった。並べているなら、プラグインがこの版に上げるときに合わせる、と PR 本文に書く。

### n1 (Nit): `limits` で `deck.tableHeavy` と `written.tableHeavy` を両方広げている
- `lib/deck-rules.ts:339`。`prepareDeck` は `tableHeavy` をそのまま残すので、どちらか 1 つ(書き手の値である `written.tableHeavy`)で足りる。2 つあると、片方だけ違う値が来たときにどちらが勝つのか読み手が迷う。

### n2 (Nit): 割合の比較が浮動小数の誤差で境目を外すことがある
- `lib/deck-rules.ts:347`(`tables >= limits.share * figureSlides.length`)。
- 根拠: `share` が 0.05〜1 の 0.01 刻みで、図のスライドが 6〜200 枚の組を総当たりすると、ちょうど境目の 27 組で警告が出ない(例: `share: 0.07`・100 枚・表 7 枚は `0.07 * 100 = 7.000000000000001`)。既定の 0.4 では起きない。
- 直し方: `tables >= limits.share * figureSlides.length - 1e-9` か、`100 * tables >= Math.round(100 * limits.share) * figureSlides.length` にする。

### n3 (Nit): 表の形の部品の一部が `TABLES` に無い
- `lib/deck-rules.ts:239`。`why-why-table`・`check-sheet`・`is-is-not` も見た目は表だが、数えない。ADR D33 の背景は 7 つを挙げているので実装は ADR どおり。入れないなら「表の形でも、構造のある部品(なぜなぜ・チェックシート・is/is not)は数えない」と ADR に 1 行書いておくと、後で迷わない。

## 数

Blocker 1 / Major 1 / Minor 3 / nit 3
