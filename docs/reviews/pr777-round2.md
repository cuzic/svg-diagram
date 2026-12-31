# PR #777 review (Opus, round 2)

Blocker 0 / Major 0 / Minor 0 / Nit 1

対象: base `origin/main` @ `b1c4e8ef` … head `feat/em-mark` @ `fdddd18d`(round 1 の直し `d1e8ef46`・`3f3755ce`・`fa719ed9`・`fdddd18d`)。仕様は `docs/adr/0151-em-mark.md`、round 1 は `docs/reviews/pr777-round1.md`。

## 結論

round 1 の M1・m1〜m3・n1〜n4 はすべて直っている。直しで増えた問題は無く、round 1 で見落とした問題も見つからなかった。残るのは表のセルの文の小さな取りこぼし(r2-n1)だけで、マージを止めるものではない。

確かめたこと:

- **M1(オーナーの決定どおり)**: `assertNoMarkOnFill` を切り出し、`assertSolidText` はその先頭で呼ぶ。`stat()` は `assertNoMarkOnFill` だけを呼ぶ。手で確かめた結果:
  - `box`・`banner`・`swimlane`・`rewrite(box)` の `solid` での `em.danger()` と、`box` の `bodyTone` は、今までどおり `draws white text` で throw する。
  - `stat('1', ['a ', em.danger('b')], {tone: 'solid' | 'c1'})` は throw せずに描く(main と同じ)。`solid-danger` の図で `a11y-text-contrast` が 1 件出ることはテストで固定してある。
  - `stat` の地は、`c1`・`solid` とも `stat(): em.mark() in lines[1] …` で throw する。
  - `rewrite` で `stat` を `solid` に変えたときに、ラベルの `muted` で throw するのは main の時点からの性質(`rewrite` は main でも `assertSolidText` を呼ぶ)で、この PR の変更ではない。
- **m1**: README の `em.mark()` の節と ADR 0151 の D2 に、`#fde68a` が組み込みの色になることを書いてある。`tones` の `#fde68a` に `dark` を付けると throw すること、付けなければ暗い見た目で `#4a4114` になることをテストで固定してある。
- **m2**: `TextBox` に `dim` を足し、`boxXml` から `paragraphsOf` に渡し、`sp.mark && !dim` のときだけ `highlight` を書く。`boxXml` を通る呼び出し元(box・banner・caption・states・cause・label・decoration)は、`LaidOutBox` を広げて渡すか、`dim` を持たない `plainBox` かのどちらかで、型は広がるだけで壊れない。`spotlight` で薄くした caption・banner・帯の無い group の題・box に地を書き、SVG・HTML・PPTX の 3 経路とも `#fde68a` が 0 件であることを手で確かめた(薄くしない図ではどれも描かれる)。PPTX で薄くした箱の地の語は、地の無い run として `sp.tone` の無い枝に落ち、`base` の色で描かれる(PPTX は `spotlight` の色を落とさない既存の性質のまま)。
- **m3**: round 1 で通り抜けた 4 つの変異を当て直し、すべて落ちる。`test/dark-theme.test.ts` に地の対(`dark(MARK.light) === MARK.dark`、両方の見た目の 4.5:1、暗いページとの差)と、地のある箱を作る図が足してある。
- **n1**: 断る所の `assert.throws` が、`^Error: box\(\):` のように部品の名から確かめる形になった。
- **n2**: `em.mark()` を表のセルに渡すと `(em.mark() is not supported in table cells yet, ADR 0151 U2)` と言う(r2-n1 を除く)。
- **n3**: README の入れ子の文に `em.mark(em.b('..'))` / `em.b(em.mark('..'))` が足してある。HTML の地に `border-radius:3px` が付き、`lib/html-table.ts` のコードの地と同じ形になった。
- **n4**: ADR の D3 の SVG の項が「地のある run の行は(地の無い行も)」「地の無い run は今のバイト列のまま」に直っている。
- `examples/out/pptx-golden.json` は `emphasis` の 1 行だけが変わる。
- CI(`fdddd18d`): 12/12 pass(`golden (examples/out)` を含む)。
- `tsc -p .` は通る。`node --test` の `em-mark`(19)・`dark-theme`・`source-locations-builders`・`group-header-band` と、`pure-exports`・`core-purity`・`compose`・`colour-tones`・`stat*`・`spotlight*`・`pptx*`・`html*` の 24 ファイルは通る。`rich` は既知の環境依存(`image-labels` の tspan の lint)の 1 件だけが落ちる。

## CI

- 12/12 pass(`golden (examples/out)`・`ooxml-xsd`・`pack`・`smoke` 6 件・`test (1/3)〜(3/3)`)。round 1 で落ちていた PPTX の golden は `fdddd18d` で作り直してある。

## 手で当てた変異(14 個。すべて落ちる)

1. `stat()` から `assertSolidText` を呼ぶ形に戻す(M1)。
2. `assertSolidText` から `assertNoMarkOnFill` の呼び出しを外す。
3. `assertNoMarkOnFill` の条件を `ownsFillText` から `isSolidTone` に変える(`c1`〜`c6` を通す)。
4. `assertNoMarkOnFill` で `spans` を見ず `lines` だけを見る。
5. `assertSolidText` の色の検査を外す(`rich` が落ちる。`box` の色の throw は既存のテストが守っている)。
6. PPTX の `sp.mark && !dim` から `&& !dim` を外す(m2)。
7. `boxXml` から `paragraphsOf` に `b.dim` を渡さない(m2)。
8. HTML の地の条件から `&& !dim` を外す。
9. HTML の `s.mark ? PALETTE.text :` を外す。
10. SVG の `spanTspans` の `sp.mark ? PALETTE.text :` を外す。
11. caption の地のコントラストの検査を外す。
12. 表のセルの文を前の文に戻す。
13. HTML の地の `border-radius:3px` を外す。
14. `DARK_OF` から地の対を外す(`dark-theme` が 6 件、`em-mark` が 5 件落ちる)。

## 指摘

### r2-n1 (Nit): 表のセルの `em.b(em.mark('..'))` は、まだ「em.b() and the colours」と言う

- `lib/rich.ts:64`
- n2 の直しは、いちばん外の部品の `part.mark` だけを見る。`em.mark(em.b('b'))` は `em.mark() is not supported in table cells yet` と言うが、README が同じものとする `em.b(em.mark('b'))` は外が `em.b` なので、`(em.b() and the colours are not supported in table cells yet: give the whole cell bold / tone)` のままになる(手で確かめた)。throw すること自体は正しく、文が地のことを言わないだけ。
- 直し方: 部品の中を `of` でたどって `mark` があるかを見る(例: `const hasMark = (p: Styled): boolean => !!p.mark || (typeof p.of !== 'string' && hasMark(p.of))`)。テストに `em.b(em.mark('b'))` を 1 行足す。U2 で表のセルに地を入れるときに消える文なので、今は直さなくてもよい。

## Open questions への意見(オーナーが決める)

無し。round 1 の 2 件(M1 の `stat` の色、m2 の PPTX の薄くした箱)は、どちらも推奨どおりに決まり、実装と文書に入っている。

## 確かめたが問題の無かったこと

- HTML の地の `border-radius:3px` は `box-shadow` の広がり(2px)にも効くので、角の見た目は SVG の地(半径 3)とほぼ同じ。行で割れた地の語句は、ブラウザの既定(`box-decoration-break: slice`)で、最初と最後の片だけが丸くなる。表のセルのコードと同じ性質で、問題ではない。
- 予約した `#fde68a`: `ALLOWED_COLORS`・`LIGHT_COLORS`・`DARK_OF`・ブランドの palette の暗い表のどれにも同じ対で入り、他のトークンとの衝突は無い(round 1 と同じ)。テストの `doesNotMatch(svg, /fill="#fde68a"/)` は暗い見た目の図なので当然に通るが、`#4a4114` に置き換わることの確認は同じテストの `match` が担っている。
- ADR 0151 の D1 の「検査は `assertSolidText` の中に置き … `stat.ts` からも呼ぶ」の文は残っているが、すぐ下にオーナーの決定(`stat` は `assertNoMarkOnFill` だけ)が足してあり、読み違える余地は無い。
- `assertNoMarkOnFill` は新しい公開の関数だが、`em-mark.test.ts` が直接呼び、`source-locations-builders.test.ts` の `internalExports` にも足してある(`pure-exports` は通る)。
- round 1 で見た範囲(`richOf`・配置・SVG・HTML・PPTX・色・検査・描いた後の検査)を `origin/main` との差分で読み直し、新しい問題は無かった。

## 収束の判断

収束した。Blocker・Major・Minor は 0 件で、残る r2-n1 は U2 で消える文の取りこぼしなので、このままマージしてよい(直すなら数行とテスト 1 行)。
