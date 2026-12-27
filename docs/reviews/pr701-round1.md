# PR #701 review (Opus, round 1)

対象: `fix/term-variant-callouts` @ `3774490ef48a6fdd74ef9b253c6391a03f90c054`(Closes #693)

## 結論

方向は正しい。`termWords` に語の拾い方をまとめたことで、`termVariants`・`termFindings` の `wordRefs`・`deck-rules.ts` の D30 が同じ語を見るようになり、前より食い違いが減った。`locatedTexts` の既定 `withCode = true` で `stock-phrase-rules.ts` / `placeholder-rules.ts` の読み方は変わらない。`node --test test/consistency.test.ts test/deck-rules.test.ts` は 30/30 で通る。source の付け方も確かめた。`withSource` で印を付けた `{cells}` 行を mono 列と地の文の列に分けて渡すと、`term-variant` の `loc` / `related` は box と地の文のセルの行の印を指し、mono のセルの印は入らない。印の無い配列の行は表の帯の印になるが、これは main と同じ。

ただ、Issue の再現が通るのは、2 行目に `--host` があってコマンドの判定に当たるからにすぎない。JSON spec(デッキ)の表は `mono` を持たないので、長いオプションの無いコマンド(`acmecloud login`、`npm install acmecloud`)は今も同じ警告を出す。もう 1 つ、`/` を語の境目から外したことで、地の文の「AWS/Azure」「GitHub/GitLab」のような並べ書きの語を数えなくなった。PR 本文の「見逃すようになるもの」には書かれていない。

## 前の round

なし。

## 指摘

### M1 (Major): spec(デッキ)の表のコマンドは、長いオプションが無いと今も表記ゆれに数えられる
- `lib/term-rules.ts:55-56`(`COMMAND`・`latinWords`)、`lib/spec-parts/table.ts:15`(列の schema に `mono` が無い)。
- 根拠: `termVariants(['AcmeCloud の CLI を入れる', X])` が、X = `acmecloud login`、`npm install acmecloud`、`brew install acmecloud`、`acmecloud login -u me` で `[["AcmeCloud","acmecloud"]]` を返す。Issue の再現の 2 行目を `acmecloud login` にすると、図の `term-variant` もデッキの `deck-term-variant` も元どおり出る。DSL なら `mono: true` で避けられるが、spec には逃げ道が無い。そのため Issue の主な場面(デッキの手順の表)が半分しか直っていない。
- 直し方: spec の表の列に `mono: {type: 'boolean'}` を足して、そのまま `table()` に渡す。DSL の `table()` と `cellOf` は既に `mono` を扱うので、schema に 1 行足すだけで済む。D30 の `specTexts` と図の `locatedTexts` の両方で、その列を飛ばす。これを #693 の範囲外とするなら、Issue を閉じずに残すか、spec の `mono` の Issue を別に立てて PR 本文にリンクする。あわせて、`acmecloud login` のように `--` の無い行が spec では今も出ることを「残るもの」として PR 本文に書く。

### M2 (Major): `/` に接する語を全て外したので、地の文の並べ書きの表記ゆれを見逃す(PR 本文に書かれていない)
- `lib/term-rules.ts:54`(`LATIN` の前後の否定にある `/`)。
- 根拠: `termWords('AWS/Azure と aws')` は `['aws']` になり、`AWS` と `Azure` が消える。`termVariants(['GitHub/Gitlab を使う'])` も語を 1 つも拾わない。「GitHub/GitLab」「iOS/Android」「Slack/Teams」は日本語のスライドでよく見る書き方なので、その中の「Github」「Gitlab」のような綴りの揺れを数えなくなる。一方、全角の「Github／GitHub」は今までどおり出るので、半角と全角で扱いが分かれる。PR 本文が挙げる見逃し(`Node.js`、` --` の行)には入っていない。
- 直し方: `/` は、トークン(空白で区切った ASCII の塊)が他にもコードらしさを持つときだけ、語のつなぎとみなす。たとえば `://` を含む、`/` `~/` `./` `../` で始まる、`.` `\` `@` `:` を含む、のどれか。具体的には、`LATIN` の否定から `/` を外し、`latinWords` で先に `t.replace(/\S*(?::\/\/|(?:^|\s)[~.]{0,2}\/)\S*/g, ' ')` のような置き換えで URL とパスを消す。これを入れるなら `'AWS/Azure と aws'` で `[['AWS','aws']]` が出るテストを足す。仕様としてこのまま残すなら、PR 本文の「見逃すようになるもの」に書き、テストで見逃しを固定する。

### m1 (Minor): セルの `mono: false` が列の `mono: true` に負ける
- `lib/term-rules.ts:28`。
- 根拠: 描画側は `cellOf` で `mono: c.mono ?? col.mono`(`lib/layout-table.ts:54`)と決める。つまり、mono の列の中でも `{text, mono: false}` のセルは地の文として描かれる。ところが PR は `!cols[j]?.mono && !c.mono` で判定するので、そのセルを読まない。手で確かめると、`table([{label:'c', mono:true}], [[{text:'acmecloud を同期する', mono:false}]])` と box「AcmeCloud を入れる」で `term-variant` は 0 件だった。
- 直し方: `const m = typeof c === 'object' && c !== null && 'mono' in c ? c.mono : cols[j]?.mono; if (!m) walk(...)` のように、描画と同じ優先順位にする。テストを 1 つ足す。

### m2 (Minor): クエリ・フラグメント・代入の中の語は今も数える
- `lib/term-rules.ts:54`。
- 根拠: `https://example.com/?q=acmecloud`、`docs#acmecloud`、`acmecloud=1`、`export ACMECLOUD=1` が、どれも「AcmeCloud」とのゆれになる。`=` `#` `?` `&` が境目に入っていないため。`"acmecloud": "^1.0"`(設定の断片)と `acmecloud,example` も同じく数える。
- 直し方: M2 の置き換えで URL を丸ごと消せば `?q=` と `#` は片付く。`=` は前後の否定の文字集合に足す(地の文の `=` に英字が続くことはまれ)。

### m3 (Minor): テストが新しい枝の形を一部しか通らない
- `test/consistency.test.ts` の追加テスト。
- 根拠: mono のテストは配列の行しか使っていない。`{cells, tone}` の行、mono の列と地の文の列が混ざった行、`mono: false` で上書きしたセル、spec 側の `--` の無いコマンド(M1)、地の文の `/`(M2)はどれもテストに無い。`{cells}` の枝(`'cells' in row ? row.cells`)を消しても、今のテストは通ってしまう。
- 直し方: `{cells: ['acmecloud sync', 'acmecloud を同期する']}` を mono の列と地の文の列で渡して 1 件出ることを確かめるケースと、m1 のケースを足す。M1・M2 をどう決めたかも、テストで固定する。

### n1 (nit): コマンドの判定は文字列全体に効く
- `lib/term-rules.ts:55`。地の文の 1 文に ` --force` があると、その文の英字の語が全て消える(`'Github の --force は危険。GitHub に置く'` で何も拾わない)。PR 本文に書かれているので意図どおり。箱の body のように長い文字列では影響が大きくなるので、将来は `--` を含む空白区切りのトークンとその直前の語だけを外す、くらいに絞れる。

### n2 (nit): 区切りなしのラベルの語が消える
- `lib/term-rules.ts:54` の lookbehind `[A-Za-z0-9_-][.:]+`。`Tool:Github`、`Ver.GitHub`、`AWS:3` のように、ASCII の語に `.` `:` で詰めて続く語は拾わない。「例:GitHub」のように直前が和文なら拾う。まれなので、記録だけ。

### n3 (nit、前からあるもの): バッジのセルは term の検査に読まれない
- `{badge: '…'}` の `badge` は `TEXT_KEYS`(`lib/term-rules.ts:8`)に無いので、この PR の前も後もバッジの語は数えない。mono の枝の判定には影響しない。今回直す必要は無い。

## 判定

converged: no (Blocker 0 / Major 2 / Minor 3 / nit 3)

## 対応

- M1: この PR では扱わない。spec の表に `mono` を足すのは Issue #693 の本文で「表のセルのインラインのコードの Issue と合わせて足す」と決められているため。Issue の再現(`--host` のある行)は通る。`--` の無いコマンドだけの行(`npm install acmecloud` など)は残る限界として PR 本文に書いた。
- M2: 直した。`/` を語の境目から外し、URL(`://`)・`\` を含むパス・`/` `~/` `./` で始まるパスを先に丸ごと消す形にした。地の文の「AWS/Azure」は 2 語として数える(テストで固定)。
- m1: 直した。セルの `mono` を列より先に見る(描画と同じ)。
- m2: 扱わない(クエリ文字列・環境変数の代入はまれ。記録のみ)。
- m3: `{cells}` の行、`mono: false` の上書き、「AWS/Azure」、日本語に続く `~/…` のテストを足した。
- n1〜n3: 記録のみ。
