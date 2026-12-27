# PR #701 review (Opus, round 2)

対象: `fix/term-variant-callouts` @ `b3ab3b21`(Closes #693)

## 結論

round 1 の直しは、直すと書いたものは正しく入っている。M2(地の文の「AWS/Azure」)は ASCII の並べ書きでは 2 語として数えるようになった。m1(セルの `mono` を列より先に見る)は描画の `cellOf`(`lib/layout-table.ts:54` の `c.mono ?? col.mono`)と同じ優先順位で、`{text, mono: undefined}` のように `mono` が書かれていても値が無いセルは列に従う。これも描画と同じ。`node --test test/consistency.test.ts test/deck-rules.test.ts` は 30/30 で通る。mono の枝が働くのは `columns` と `rows` を両方持つ band(`TableBand` と wireframe の `WfTable`)だけで、ほかの部品の読み方は変わらない。

ただ、M2 を直したときに `/` を「`/` `~/` `./` で始まるパス」だけに絞ったので、Issue が名指しする「ドメイン・パッケージの ID が `/` でつながった塊」(`github.com/acme/acmecloud`、`@acmecorp/acmecloud`、`ghcr.io/acmecorp/acmecloud`)の中の語を、今も製品名のゆれとして数える。逆に、和文の直後の `/`(「オンプレ/Azure」)は絶対パスとみなされて、地の文の語が消える。M1 を見送ることは、Issue の本文が根拠になっている。

## 前の round

- M1(spec の表のコマンド): 見送り。Issue #693 の「直し方の案」2 に「spec の表は今 `mono` を持たないので、表のセルのインラインのコードの Issue と合わせて足す」とあり、その Issue は #694 として立っている(#694 の本文に「等幅の断片は、表記ゆれの検査(`term-variant`)に数えない」とある)。見送りの根拠はある。ただ、PR 本文の「残る限界」に #694 へのリンクが無い(n1)。
- M2: ASCII の「AWS/Azure」「Github/GitHub」は直った。ただ、新しく 2 つの穴ができた(M1・m1)。
- m1: 直った。描画と同じ優先順位になっている。
- m2: 記録のみ。妥当。
- m3: 足されたテストは、`{cells}` の行、`mono: false` の上書き、「AWS/Azure」、和文に続く `~/…`。ただ `{cells}` のテスト(`test/consistency.test.ts:41`)は 1 列だけで、round 1 が求めた「mono の列と地の文の列が混ざった行」は無い(n2)。

## 指摘

### M1 (Major): `/` でつながったドメイン・パッケージの ID の中の語を、今も数える
- `lib/term-rules.ts:56`(`CODE`)。
- 根拠: `termWords` の結果は次のとおり。
  - `github.com/acmecorp/acmecloud` → `["acmecorp","acmecloud"]`
  - `npm install @acmecorp/acmecloud` → `["npm","install","acmecloud"]`
  - `docker pull ghcr.io/acmecorp/acmecloud` → `[…,"acmecorp","acmecloud"]`
  - `go install github.com/acme/acmecloud@latest` → `["install","acme"]`
  - `src/acmecloud/index.ts` → `["src","acmecloud"]`

  どれも「AcmeCloud」と並べると `term-variant` / `deck-term-variant` が出る。Issue の期待には「ドメイン・URL・パッケージの ID・パスの一部(`.` `/` `:` `@` `\` でつながった塊の中の語)は、表記ゆれに数えない」とある。スキームの無いリポジトリの URL、npm のスコープ付きパッケージ、コンテナのイメージ名はコマンドの表によく出るので、Issue の主な場面がまだ残っている。round 1 の M2 は「トークンが他にもコードらしさ(`.` `\` `@` `:`)を持つときだけ `/` を語のつなぎとみなす」という条件を挙げていたが、入ったのは「`/` で始まる」の枝だけだった。
- 直し方: `CODE` に、`/` と、内側の `.` `@` `:`(すぐ後に英数字が続くもの)を両方含む ASCII のトークンを丸ごと消す枝を 1 つ足す。
  ```ts
  |(?<![\w.~:/@-])(?=[\w.~:@-]*\/)(?=[\w.~:/@-]*[.@:]\w)[\w.~:/@-]+
  ```
  手で試した結果、上の 5 例は全て語を拾わなくなる。`AWS/Azure と aws`、`AWS/Azure. と aws`(文末の `.`)、`GitHub/GitLab: 比べる`(ラベルの `:`)、`Github/GitHub` は今までどおり 2 語のまま。今のテスト 30 件にも影響しない。テストは `github.com/acmecorp/acmecloud` と `npm install @acmecorp/acmecloud` を #693 のテストの `code` の配列に足せばよい。`acmecorp/acmecloud`(リポジトリの短い名前)は地の文の A/B と見分けられないので、PR 本文の「見逃すようになるもの」ではなく「残る限界」に書く。

### m1 (Minor): 和文の直後の `/` を絶対パスとみなし、地の文の語を消す(main より悪くなる)
- `lib/term-rules.ts:56`(`CODE` の 3 つ目の枝の lookbehind `(?<![A-Za-z0-9_.~-])`)。
- 根拠: lookbehind が ASCII しか見ないので、「オンプレ/Azure」の `/Azure` はパスとして消える。`termWords('オンプレ/Azure と azure')` は `["オンプレ","azure"]` を返し、`Azure` / `azure` のゆれを見逃す。`クライアント/Server` も同じ。main の `LATIN` ではどちらも語として数えていた。日本語のスライドでは「オンプレ/AWS」「社内/Slack」のように和文と英字を `/` で並べる書き方がよくある。一方、テストが固定している「設定は~/acmecloud/bin」は `~/` があるのでパスとみなしてよい。
- 直し方: `~/` `./` `../` は今の lookbehind のままにする。`~` も `.` も付かない裸の `/` は、行頭・空白・開き括弧の後に限る。
  ```ts
  (?:(?<=^|[\s(（「『"'[])\/|(?<![A-Za-z0-9_.~-])(?:~|\.{1,2})\/)[\w.~/@-]+
  ```
  手で試した結果、`設定は~/acmecloud/bin`、`/acmecloud コマンド`、`パスは /usr/local/acme`、`（/etc/acme）`、`設定は ./acme/bin` は今までどおり消え、`オンプレ/Azure` は残る。`assert.deepEqual(termVariants(['オンプレ/Azure を使う', 'azure の料金']), [['Azure', 'azure']])` のテストを足す。

### n1 (nit): 「残る限界」に #694 へのリンクが無い
- PR 本文の「残る限界」。spec の表に `mono` を足す作業は #694 が受け持つ(#694 の本文 49 行目)。「#694 で `mono` を足すときに消える」と番号を書いておけば、#693 を閉じても後で追える。

### n2 (nit): `{cells}` の行のテストが 1 列だけ
- `test/consistency.test.ts:41`。mono の列と地の文の列が混ざった `{cells}` の行で、地の文の側のセル(列の番号 `j` の対応)だけが数えられることを確かめるケースが無い。`table([{label:'コマンド', mono:true}, {label:'説明'}], [{cells: ['acmecloud sync', 'acmecloud を同期する']}])` で 1 件出ることを 1 行足すとよい。

### n3 (nit、記録のみ): `\` の枝はトークンを丸ごと消す
- `lib/term-rules.ts:56` の 2 つ目の枝。`Github\GitHub` のように `\` で詰めて書いた語や、`C:\Program Files\AcmeCloud` の `Files\AcmeCloud` も消える。地の文で `\` を語のあいだに詰めて書くことはまれで、`円記号 \ と …` や `改行は \n、…` のように前後に空白か和文がある場合は周りの語を拾う(試した)。全角の英字(`ＡｃｍｅＣｌｏｕｄ`)と全角の `／` は前から語に数えず、この PR でも変わらない。直す必要は無い。

### n4 (nit、記録のみ): URL の途中の `,` `(` と、コマンドの短いオプション
- `https://example.com/a,acmecloud`、`https://example.com/(acmecloud)` は、`,` `(` で URL の枝が止まり、その後ろの語を数える。`acmecloud login -u me` は短いオプションなのでコマンドの行とみなさない(round 1 の M1 と同じく #694 の範囲)。どちらもまれなので記録のみ。

## 判定

converged: no (Blocker 0 / Major 1 / Minor 1 / nit 4)

## 対応

- M1: 直した。`/` と、内側の `.` `@` `:` を両方含むトークン(`github.com/acmecorp/acmecloud`、`@acmecorp/acmecloud`、`src/acmecloud/index.ts`)を丸ごと外す枝を足した。テストで固定。
- m1: 直した。`~` も `.` も付かない `/` は、行頭・空白・開き括弧の後だけをパスの始まりとみなす。「オンプレ/Azure」の `Azure` は数える(テストで固定)。
- n1: PR 本文に #694 へのリンクを足した。
- n2: mono の列と地の文の列が混ざった `{cells}` の行のテストを足した。
- n3・n4: 記録のみ。
