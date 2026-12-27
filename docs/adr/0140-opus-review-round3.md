# ADR 0140 Opus レビュー 3 回目

対象は `docs/adr/0140-site-slide-cache.md`(35db5b8e)です。次のコードと突き合わせました: `site-diagram.ts`、`lib/present/render-deck.ts`、`lib/deck-render-figure.ts`、`lib/load-source.ts`、`lib/measure.ts`、`lib/font-metrics.ts`、`drift-cache-io.ts`、`lib/drift-cache.ts`、`lib/source-deps.ts`、`lib/resolve-hook.ts`、`lib/image-file.ts`、`lib/dsl/image.ts`、`lib/dsl/render.ts`、`lib/deck-file.ts`、`lib/deck-video.ts`、`lib/slide-budget.ts`。

scratchpad で 1 つ試しました。ESM のローダーが、差し替えた `fs.readFileSync` を通るかどうかです。

| Node の版 | 結果 |
|---|---|
| v26.13.0 | 通る(読んだ `.mjs` 2 本が記録に入った) |
| v25.9.0 | 通らない(記録は空) |
| v22.22.1 | 通らない(記録は空) |

## 2 回目の指摘の確認

- **M1′: 直った。** l.138 で記録の範囲を各スライドを描く間に限り、l.140-141 で鍵で見るファイルを (2) から除いた。不変の条件もテストで守る。
- **M2′: 直ったのは Node v26 だけ。** l.142-144 で `sources` と `depsOf().files` と svg-diagram 自身を (2) から除いた。Node v26 では正しい。ただし、その前提(ローダーが公開の fs を通る)が v26 未満では崩れる。下の M1″ を参照。
- **m1′: 直った。** l.260。
- **m2′: 直った。** 限界(l.309)とテスト(l.297)に入った。
- **m3′: 直った。** l.145。`readImage` は毎回ファイルを読み直す(`image-file.ts:26`、`dsl/render.ts:16-17` の `detach` が帯を複製し、`unresolved` の絵を読む)ので、(1) で漏れない。
- **m4′: 直った。** l.219。
- **m5′: 直った。** l.224。
- **n1〜n7: 直った。** 場所は l.249、l.168、l.221、l.247-248、l.147 と l.306、l.172-174、l.204-205。

## Blocker

なし。

## Major

### M1″. Node v26 未満では、`./` や `../` 以外で import したローカルのモジュールが、鍵にも「読んだファイル」にも入らない。直しても古いスライドを使い回す

- **根拠**
  - `depsOf` が辿るのは、`./` と `../` で始まる指定だけ(`source-deps.ts:9` の `SPEC`)。次のような import は辿らないし、`unfollowable` にもならない(`:18` は変数の `import(` だけを見る)。
    - package.json の `imports` を使う `#shared/brand.ts`
    - 絶対パス
    - `file:` の URL
  - これらのモジュールを鍵の外で拾えるのは、ローダーの読み込みが記録に入る場合だけ。上の実験のとおり、それは Node v26 だけで、v25.9 と v22.22 では記録が空になる。
  - `engines` は `>=22.18`(`package.json:57`)。利用者の Node の版はまだ聞いていない(l.289)。
  - そのため、たとえば `#shared/theme.ts` の色を変えても、そのモジュールを使うスライドは全部当たり、古い SVG が出る。キャッシュを使わないときと出力が違う。
  - この場合は「限界」(l.304-309)に無い。l.307 が書いているのは `node_modules` だけ。
- **直し方**(どちらか 1 つ)
  1. `lib/resolve-hook.ts:42` の `recordResolved` を、キャッシュの記録にもつなぐ。このフックは、どの版でも、`node_modules` と自身を除くローカルのモジュールの解決をすべて通知する。通知された URL のファイルを、そのときの中身のハッシュと一緒にスライドごとの記録に入れる。ESM と同じく 1 度しか読まれないので、(1)+(2) の足し合わせで拾える。そのうえで (2) から `depsOf().files` を除く。版に頼らなくなり、`site-diagram.ts:135` の今の使い方とも合う。
  2. `depsOf` で、指定が `#`・`/`・`file:` で始まる import のあるファイルを `unfollowable` に入れる。そのスライドだけ毎回描く。直しは 1 行だが、`#imports` を使うプロジェクトではキャッシュが効かない。
  - あわせて、テスト(l.296)を Node v22 でも回す。ADR の「Node v26 では」(l.143)の書き方も、版に頼らない形に改める。

## Minor

### m1″. (2) から除いた `.ts` のソースを、補助のモジュールがデータとして読むと漏れる

- **根拠**: l.142 は、パスが合えば (2) から除く。補助のモジュールがトップレベルで、別の図のソース(`depsOf().files` に入るもの)を `readFileSync` で読み、コードの一覧として描くことがある。研修のデッキではありうる。そのとき、読む側のスライドの鍵にはそのファイルが無く、(2) からも消える。
- **直し方**: m3′ と同じく、パスではなく呼び出しで見分ける(ローダー経由の読み込みだけを除く)。M1″ の直し方 1 を取るなら、ローダーの分は `recordResolved` で拾えるので、記録の `readFileSync` を (2) から除く必要がなくなる。少なくとも「限界」に書く。

### m2″. 重なりの確かめに使う realpath は、まだ無いフォルダでは失敗する

- **根拠**: l.219 は realpath で比べる。初回は `<cache-dir>/site` も `--out` もまだ無いことが多い。
- **直し方**: 「あるところまで上がって realpath を取り、残りをつなぐ」と書く。

## Nit

- **n1″**: 2 つの `site` を同時に回すと、片方が `site/` を作り、印のファイルを書く前に項目を書くことがある。もう片方はそれを「印の無い空でない `site/`」と見て、誤りで止まる(l.216)。直し方: `mkdir` の直後に印のファイルを最初に書く。または、中が項目の形の名前と `*.tmp` だけなら自分のものとみなす。
- **n2″**: l.147 の「記録できない読み方」に、`fs.promises.open` で開いて `FileHandle.readFile` で読む道も足す。`fs.promises.readFile` の差し替えが `node:fs/promises` に効くことは、v22 と v26 で確かめた。
- **n3″**: D2a′ の「その場で測る」では、`font-metrics.ts` を先に読み込んでおく必要がある。描くスライドの文字が 0 件だと、`measureAll` は読み込まずに返る(`measure.ts:134`)。直し方: `renderDeck` の始めに読み込むと書く。
- **n4″**: l.205 の「警告は保存してあるので、当たった回にも同じに出る」は、`warnings` の配列に入るものだけの話。描画の中の `console.warn` は当たった回には出ない。そう一言添える。

## 当たらなかったもの

確かめて、問題が無かったもの:

- **計測が途中で Chromium に落ちる道**(`measure.ts:149-152`): `site` は先に `outlineFontCheck` で、HarfBuzz と sans・mono の 400・700 のフォントがあることを求める(`font-metrics.ts:247-255`、`site-diagram.ts:146`)。`emoji` は計測の family として頼まれない。そのため `site` ではこの道に入らない。
- **JSON の図の絵の相対パス**: 作業中のフォルダから読む(`image-node.ts:13`、`dsl/render.ts:17`)。作業中のフォルダは鍵に入っている。
- **`.json` の図の中身**: スライドの中に埋め込まれる(`deck-file.ts:58`)ので、鍵に入る。
- **デッキの階層の `fit`**: `fitOf` で鍵に入る。`autoColumns` は `fitOf` とスライドだけで決まる(`deck-spec-core.ts:406`)。
- **5 秒の目標**: 全部が当たる回は、モジュールの import が無い。ハッシュは `hashOf` が 1 回の実行で 1 ファイル 1 回に覚える(`drift-cache-io.ts:113-116`)。目標に届く見込みは変わらない。

---

確かめていないこと:

- M1″ は、実験では Node v22 と v25 で TS ではなく `.mjs` を使った(v22 のこの機械の node は TS を外せない)。ローダーの道は同じと見ている。
- `recordResolved` が、`#imports` の解決のたびに確実に呼ばれるかは、コードを読んだだけで、動かしてはいない。
- 計測の数字は再現していない。
