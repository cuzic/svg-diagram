# PR #676 レビュー(round 1): routeStrip の JSON spec の部品(ADR 0125 U2 / D11)

## Method

- `/home/cuzic/src/svg-diagram-routeimpl-u2`(PR head 98959abe)で `git diff feat/route-strip...HEAD` を読んだ。U1 は対象外。AGENTS.md、ADR 0125 の D1・D3・D9・D11・U2 のテスト計画と照らした。
- 既存の部品の足し方(forest U2 = be2165d7、timeline の `lib/spec-parts/timeline.ts`・`r3.ts`・`selective/timeline.ts`、`spec-cli-parts.ts`、`package.json`、`scripts/check-package-bundles.ts`、`test/fixtures/*`)と比べた。
- 実行したもの:
  - `node --test` で spec-route-strip / spec-selective / spec / public-exports / pure-exports / schema-files / side-effects / spec-r3 を回した: 216 件すべて pass。`test/package.test.ts` も 10 件 pass。
  - `pnpm typecheck` は通った。
  - scratch(`/tmp/claude-1002/s/413198009743/scratchpad/review676/a.ts`・`b.ts`)で `validateSpec` に次を入れた: 字数の上限(title 21・sub 31・leg 11・note 31・label 31)、空・空白・改行、時刻が数・3 字・6 字、`48:00`、`lang`/`_lang` を部品に書く、0 分の本、canvas。selective 版の `validateSpec` には点の `tone`・最後の `leg`・逆転を入れた。
  - `pptx-deck` と `slides` で `examples/route-strip-deck.json` を描いた。PPTX は `p:pic` が 0、`sysDot` が 5。`spec-diagram.ts --part route-strip` で、spec の `lang: "en"`、canvas 1280×720 の場合も描いた。
  - 実行していないもの: `scripts/check-package-bundles.ts`(dist を作り直すため)、`serve`、MCP サーバ本体(このリポジトリに無い)。

確認できて問題が無かったこと:
- スキーマの上限は D1 と合っている: title 20・sub 30・leg 10・label 30・note 30、strips 1〜3、stops 2〜12、height 120〜2000、legend は boolean、tone は enum。
- `assemble` はスキーマの誤りがあると部品の `check` を呼ばない(`lib/spec.ts:92`)。このため字数・個数の誤りが二重に出ることはない。形の崩れた入力で `check` が投げることもない。`routeStripIssues` 自体も防御的に書かれている。
- `_lang`: `en: {[EN_MARK]: 'en'}` と `english(part)` で `lang: 'en'` を入れる。timeline と同じ書き方。部品に `lang`・`_lang` を書けば unknown field で断られる。selective 版でも英語の所要時間になる。
- 時刻の正規表現 `^([0-9]|[0-3][0-9]|4[0-7]):[0-5][0-9]$` は `parseClock`(`lib/clock.ts:4,12`。`\d{1,2}` と `h > 47` の組み合わせ)と同じ集合を受け付ける。`figure.schema.json`・`deck.schema.json` は `spec.schema.json#/definitions/parts` を `$ref` で参照しているので、pattern はそちらにも届く。
- 登録: `r3.ts`、`selective/route-strip.ts`、`spec-cli-parts.ts`、`package.json` の exports と sideEffects、bundle の一覧 2 か所、`side-effects.json`、`package.test.ts`、`IN_NO_SPEC_YET` からの削除、`spec-selective.test.ts`。forest U2 と比べて抜けているのは下の Minor 2・3 だけ。
- デッキの例は作り話で、PPTX でも編集できる図形として描ける。

## Findings

### Blocker

なし。

### Major

なし。

### Minor

**m1. 時刻の `maxLength: 5` のせいで、6 字以上の形の誤りが DSL と違う英語の文になる**
- 根拠: `lib/spec-parts/route-strip.ts:9` が `minLength: 4, maxLength: 5`。scratch では `at: '123456'` が `"is 6 characters; the limit is 5"` になった。`'10:40 '` や `'08:30:00'` も同じ英語の文になる。一方 5 字以内の `'8時30分'`・`' 8:30'`・`'6:4'` は check に届き、DSL と同じ「は時刻ではない…」になる。
- D3・D11 は「時刻と順序の誤りは DSL と同じ文」「実際の検査は check」と決めている。どちらの文になるかが字数で変わるのは、この決定に反する。
- `minLength: 4` は CLI では「空でない」としか読まれない。一方、エディタでは pattern と minLength の 2 つの誤りが重なって出る。
- 直し方: `{type: 'string', minLength: 1, maxLength: 16}` にする(引用される値の長さは抑えたまま、`'08:30:00'` 程度は check に届く)。テストに `at: '08:30:00'` を足し、DSL と同じ文になることを確かめる。

**m2. `docs/tree-shaking-checklist.md:146` が古いまま**
- `- [ ] routeStrip(… spec の部品は ADR 0125 U2)` のまま残っている。ADR の D9 の表(299 行目)は、このファイルを U1・U2 の両方で直すものとしている。forest U2(be2165d7)は同じ行を `[x]` にした。
- 直し方: `[x]` にし、「spec の部品 `svg-diagram/spec/parts/route-strip` も検証済み」を足す。

**m3. bundle の検査に `route-strip-rules.js` の除外が無い**
- 根拠: `scripts/check-package-bundles.ts:154` 付近。ほかの部品の spec のカタログの bundle には `...(!bands.includes('forest.js') ? ['forest-rules.js'] : [])` がある。`lib/rules.ts:4` は `route-strip-rules.ts` を静的に import している(forest-rules と同じ形)のに、route-strip 側の除外が無い。ほかの部品の bundle に道のり図の知らせが紛れ込んでも検査で気づけない(実際に紛れ込んでいるかは、build していないので確かめていない)。
- 直し方: `...(!bands.includes('route-strip.js') ? ['route-strip-rules.js', 'emit-route-strip.js', 'clock.js'] : [])` を足す。

**m4. U2 のテスト計画の一部が抜けていて、既存のテストも弱い所がある**
- ADR の U2 のテスト計画にある「点の `tone`」と「時刻が数」のスキーマの誤りが、テストに無い。
  - `test/spec-route-strip.test.ts:26` の `bad` に点の `tone` が無い。
  - 35〜49 行に `at: 830` が無い。
- 字数の上限のテストは label しか見ていない(43 行目)。title・sub・leg・note の上限は scratch では合っていたが、テストに無い。
- 28 行目の `dsl.length >= 3` と 30 行目の `some` は「DSL の誤りが spec にもある」ことしか見ない。spec にだけ余分な誤りが出ても通ってしまう。
- 直し方:
  - `bad` に `{at: '7:10', label: '岬', tone: 'danger'}` を足す。
  - `assert.deepEqual(issues, dsl.map(i => ({path: `parts[0].${i.path}`, message: i.message})))` で、両方向に一致することを確かめる。
  - 上限は `[['title',20],['sub',30],['leg',10]]` と stop の `note` を表にしてループで確かめ、`at: 830` も足す。

**m5. `clockTimes` が部品のスキーマの形を決め打ちしていて、形が変わったときに黙って壊れる**
- 根拠: `lib/schema-files.ts:45-52`。もし `until` が optional のまま別の形(`oneOf` など)になったら、`{...undefined, ...CLOCK}` で `type` の無い `{pattern, patternErrorMessage}` が書き出される。`strips.items` の形が変われば TypeError になる。テスト(`spec-route-strip.test.ts:58-66`)は `at`・`until` の pattern が同じであることしか見ていない。
- 直し方: 書き換える前に `if (stop.properties.at?.type !== 'string' || stop.properties.until?.type !== 'string') throw new Error('clockTimes: the routeStrip stop schema changed')` を置く。テストで `stop.until.type === 'string'` も確かめる。

### Nit

- `test/spec-route-strip.test.ts:63-64` は手で選んだ例だけで正規表現を確かめている。`0〜99` 時 × `00〜99` 分と 1 桁の分を全部作り、`new RegExp(pattern).test(s) === (parseClock(s) !== undefined)` で比べれば、`lib/clock.ts` との食い違いを機械的に防げる(数行で済む)。
- `test/fixtures/side-effects.json:52`: r3 の reason が「timeline, network and tree parts」のまま。route strip を足す。
- `CLOCK` という名前が `lib/clock.ts:4`(正規表現)、`lib/spec-parts/route-strip.ts:9`(スキーマの関数)、`lib/schema-files.ts:43`(pattern)の 3 か所で別の意味に使われている。後ろの 2 つは `CLOCK_FIELD`・`CLOCK_PATTERN` に名前を変えると読みやすい。
- 字数の数え方が違う(既存の問題): スキーマは UTF-16 の長さ、DSL は字単位で数える。scratch では 👨‍👩‍👧×10 が spec では 80 字、DSL では 50 字だった。サロゲートペアの漢字(𠮷)が多い label は、DSL では通り spec では断られる。全部品に共通の既存の問題なので、この PR では直さなくてよい。
- デッキの例を `slides` で描くと「24px 未満の字が 28 件」の警告が出る。forest-deck でも 2 件出るので、既存の基準の範囲内。ただ件数が多いので、`height` を外す(canvas の予算に任せる)と減るかを一度見るとよい。
- MCP の `list_diagram_parts` は `partCatalog()` から作られるので、カタログに載ったこと(`spec-route-strip.test.ts:48`)は確かめた。MCP サーバはこのリポジトリに無いので、MCP に届くのはパッケージを出して取り込んだ後になる。

## Conclusion

Blocker・Major は無い。登録の網羅、D1 の上限、`_lang` の扱い、スキーマの誤りがあるときに check を飛ばすこと、DSL と同じ文・場所で返ることは確認できた。デッキの例も描ける。マージ前に直したいのは次の 3 つ。

- m1: 6 字以上の時刻の誤りが DSL と違う文になる(D3・D11 に反する)。
- m2: tree-shaking checklist の更新漏れ(D9)。
- m4: U2 のテスト計画のうち、点の `tone` と時刻が数の場合が抜けている。

m3・m5 は小さな追加で済む防御なので、併せて入れるのがよい。

## 指摘 → 修正

| 指摘 | 直し方 |
|---|---|
| m1 | 時刻の欄を `minLength: 1, maxLength: 16` にした。`'08:30:00'` は check に届き、DSL と同じ文になる。テストに足した(`maxLength: 5` に戻すと落ちる) |
| m2 | `docs/tree-shaking-checklist.md` の `routeStrip` を `[x]` にし、spec の部品の入口も検証済みと書いた |
| m3 | 部品のカタログの bundle の除外に `route-strip-rules.js`・`emit-route-strip.js`・`clock.js` を足した(`route-strip.js` を選ばないとき) |
| m4 | 誤りのテストに点の `tone` と `'08:30:00'` を足し、spec と DSL の誤りが両方向に同じこと(`deepEqual`)を確かめる。title・sub・leg・label・note・場所の leg の上限と、時刻が数の誤りを確かめる |
| m5 | `clockTimes` は、`at`・`until` が文字列の欄でなくなったら投げる。テストで `until.type` も確かめる |
| Nit 1 | 正規表現を 0〜99 時 × 0〜99 分の 3 つの書き方で `parseClock` と突き合わせる |
| Nit 2 | `side-effects.json` の r3 の理由に route strip を足した |
| Nit 3 | `CLOCK_FIELD`・`CLOCK_PATTERN` に名前を変えた |
| Nit 4・6 | 直さない(既存の全部品に共通の字数の数え方、MCP はパッケージを出した後) |
| Nit 5 | 直さない。`height` を外すと `pptx-deck` で図の文字が 86% に縮む警告が出る(`slides` の 24px の警告は、ほかのデッキの図と同じ基準の範囲) |
