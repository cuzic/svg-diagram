# PR #770 review (Opus, round 5)

対象: base `origin/main` … head `feat/deck-fit-full-u2` @ `5b01460c`(ADR 0147 U2: 段とマスの `fit: 'full'`。D7 と、段・マスに効く D2・D3・D8。issue #767 の 2)

## 結論

4 回目の指摘(m1・m2)は直っている。どちらも、4 回目と同じ変異を作業用の写し(リポジトリの外)で当て、足したアサーションで落ちることを確かめた。
実装の誤りは今回も見つからなかった。残る指摘は、テストの穴が 1 つ(m1: 比を選ぶ段で名前つき export の `name` を渡すこと)。

実行したもの(worktree、`5b01460c`):

- `node --test test/deck-full-width.test.ts test/deck-ts-named-export.test.ts`: 29 件すべて通る。この PR が新しく足したテストのファイルは無い(この 2 つを直しただけ)。
- `npx tsc --noEmit -p .`: エラー無し。

## 前の round の指摘

| ID | 状態 | 確かめたこと |
| --- | --- | --- |
| m1 | 直った | `test/deck-full-width.test.ts:228-232` で、serve の 1 枚目と 2 枚目、4 枚目と 5 枚目の `scale(` の値を比べる。`lib/present/render-deck.ts:126` と `:157` の両方に `textSize: undefined` を足す変異は `serve: the labels as large as fill draws them` で、`:157` だけに足す変異は `serve, shares chosen: the labels as large` で落ちる。比を書いた道と比を選ぶ道の両方を別々に押さえている。 |
| m2 | 直った | `test/deck-full-width.test.ts:187-193` で、受け継いだデッキと `accept` のデッキを serve で描き、警告が無いことを見る。`lib/deck-render-figure.ts:253` を `o.miss ? …` にする変異(4 回目と同じ)は `serve: inherited` で、`&& !cfg.accept?.[FULL_WIDTH_RULE]` だけを消す変異は `serve: accepted` で落ちる。PR 本文の「テスト」の節も「エッジと serve。CLI は serve と同じ `widenColumnFigures`」に直った。 |

## 指摘

### m1 (Minor): 比を選ぶ段で、広げる描き直しに名前つき export の `name` を渡すことを、どのテストも押さえていない
- `lib/present/render-deck.ts:157`、`lib/deck-plan-node.ts:91`(どちらも比を選ぶ道で `widenColumnFigures` に渡す `{spec, source, name: named(figureKey(i, j)), ...g}`)。
- 根拠: 作業用の写しで、2 か所の `name: named(figureKey(i, j)), ` を消す変異を当てた。`test/deck-full-width.test.ts`・`test/deck-ts-named-export.test.ts` の 29 件はすべて通った。
  `test/deck-ts-named-export.test.ts` の `ADR 0147 with 0148` は、段に比(`width: 1`)を書いているので、比を書いた道(`render-deck.ts:126`、`deck-plan-node.ts:103`)しか通らない。`widenColumnFigures` の中の `base` から `name` を消す変異はこのテストで落ちるが、比を選ぶ道の呼び出し側だけで落とすものは拾えない。
  変異は絵と警告を変える。写しの外の probe で、既定の export が `canvas: 'slide'` の箱、名前つきの `free` が幅を書かない表の `.ts` を、`fit: 'full'` で比を書かない段(`columns: [{figure: 't.ts#free'}, {text: '仮の文。'}]`)に置いた。今は serve も CLI も警告無しで、serve の表の線の右端は 741.95。変異では、描き直しが既定の export を描くので空きに入らないとされ、serve・CLI の両方が `slides[0].columns[0].figure: [deck-full-width] 幅いっぱいに広げると高さが空きに入らないので、広げずに描いた` を出し、右端は 720.2(広げない)に戻る。
  ここが壊れると、比を選ぶ段に置いた名前つき export だけが広がらず、身に覚えの無い警告が出る(D7・D8 と ADR 0148 の組み合わせ)。PR 本文の表の「段を広げるときに `name` を渡さない | ADR 0147 with 0148」も、比を書いた道だけの話になっている。
- 直し方: `test/deck-ts-named-export.test.ts` の `ADR 0147 with 0148` に、比を書かない段(`columns: [{figure: 't.ts#free'}, {text: '仮の文。'}]`)のスライドを 1 枚足し、serve と `planDeckFile` で警告が無いこと(今の `assert.deepEqual([shown.errors, shown.warnings], [[], []])` と `assert.deepEqual(warned, [])` がそのまま効く)と、線の両端が段の端にあることを見る。

## 確かめて問題が無かったこと

- エッジの書き出し(`lib/pptx-deck-edge-core.ts`): `bareOf` は `room` があるときだけ当たり、段の図にも 1 度だけ `padless` を当てる。比を書いた道は `plan` が `j` のあるとき `widenedPlan` を飛ばし、`Planned` に `spec`(padless 後)・`inset`・`textSize` を残して `widenColumns` に渡す。比を選ぶ道は `chooseColumns` の見積もり・`grownPlan`・ADR 0106 の `fillWidth` が同じ `bare[j]` を使う。`widenColumns` の `drawAt(c.spec, w, c.textSize)` は 940 を超える幅を `draw(spec, at)` に、それ以下を `width` 付きの spec に回す(1 枚の図の `widenedPlan` と同じ)。作業量を減らした後(`work.simplified`)は広げない。警告は `s.fit === 'full' && !accepted[...]` で、Node の `fullOf`(`deck.slides[i].fit === 'full'`)と `cfg.accept` の条件と同じ。
- PowerPoint の段の背景(`lib/pptx/deck.ts:182`、エッジと CLI が共有)は `place.figure.inset`(`inset × k`)だけ内側に寄せる。serve の `placedFigure` と同じ。serve は `cols[j]` の `inset` を `planDeckLayout` に渡している(`render-deck.ts:176`)。
- `columnScale: 'same'`: `columnScales` が inset を除いた幅で倍率を求め、`same` で一番小さいものにそろえる。`stretchColumns` はその倍率のまま各図を `stretchToRoom` で広げるので、広げた後に `planColumns`・`planCells` が `columnScales` を計り直しても、一番小さい倍率は変わらない(広げた図の倍率は幅で k、高さが入らなければ元のまま)。inset の無い図(`.ts` の canvas)は広げないが、最小には数える。テストは `test/deck-full-width.test.ts:114-147`(比を書く・比を選ぶの両方)と `:247-266`(canvas の段)。
- 名前つき export の `name`: `widenColumnFigures` の `base` が `name` を `renderDeckFigure` に渡し、`growColumnFigure` は `more.name` で inset を読む。比を書いた道は `ADR 0147 with 0148` のテストで押さえている(`base` から消す変異で落ちる)。比を選ぶ道は上の m1。
- issue #767 の 2: `withWidthFullHint` は `spec.ts` と `spec-selective.ts` の `assemble` の両方で、図そのものの `width` が `"full"` のときだけ、パスが `width` の指摘に案内を足す。デッキの図は図ごとに検査されるので、`slides[0].figure.width` に加えて `slides[0].columns[0].figure.width`・`slides[0].cells[0].figure.width` にも同じ案内が出ることを probe で確かめた(`must be an integer (got "full"): a figure's width is a number of px; to draw it as wide as a deck slide, write "fit": "full" on the slide (or the deck) and leave width out`)。

converged: no(Minor 1)。

Blocker 0・Major 0・Minor 1・nit 0
