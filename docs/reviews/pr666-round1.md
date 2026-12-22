# PR #666 レビュー(Opus, round 1)

対象: feat/hanging-punct @ 11ce527817bf43998305162c06abdf75899d6099(`git diff origin/main...HEAD`)

## 結論
左寄せの箱で、既定の余白(padX 20)のときの動きは、オーナーの決定(2026-12-20)どおりになっている。確かめたのは、行末の「、」「。」が余白にぶら下がること、閉じ括弧と「。」」は今まで通り送ること、caption は 0 であること。ただし、次の 4 点が残る。

- CI の PowerPoint golden が赤い。
- ぶら下げた結果、1 字だけの最終行ができる。
- 余白が約物の幅とほぼ同じとき、build の lint が失敗する。
- 中央揃え・右寄せでは、約物がぶら下がらず、行が左へずれる。

converged: no(Blocker 0 / Major 4 / Minor 3 / nit 2)

## 前回
なし(round 1)。

## 指摘

### M1(Major): CI の `golden (examples/out)` が失敗している(`pptx-golden.json` を作り直していない)
- 根拠: run 50915223172 の job 157169832389 で、`pnpm golden:pptx` が `changed: immunity-map` / `✗ 1 changed, 0 new of 228` を出して exit 1。SVG の golden(`examples/out/immunity-map.svg`)は更新済みだが、PowerPoint の golden は更新していない。
- 直し方: エラーメッセージのとおり、`gh workflow run pptx-golden.yml --ref feat/hanging-punct -f update=true` を回し、artifact の `pptx-golden.json` をコミットする。その前に、`changed:` が immunity-map だけであることを確かめる。

### M2(Major): ぶら下げた「、」の後ろに 1 字だけの最終行が残る(孤立した字の直しが効かない)
- 再現(`wrapStyledAtoms`、1 字 14px、maxWidth 126、mode は phrase・bunsetsu・char のどれでも同じ):
  - `hang: 0` → `["あいうえおかきく","け、こ"]`
  - `hang: 20` → `["あいうえおかきくけ、","こ"]` ← 最終行が「こ」1 字
- 原因: `wrapStyledAtoms` の最後にある孤立した字の直し(orphan fix)は、前の行の最後の字を下ろす。その字が「、」だと `CANNOT_START_LINE` に当たるので、何も下ろさない。PR より前は、「、」を前のまとまりと一緒に送っていたので、このような行はできなかった。この変更で、新たにできるようになった。
- 直し方(どちらか):
  - (a) ぶら下げる条件に、「残りが 1 字だけの最終行にならないこと」を足す。
  - (b) 孤立した字の直しで、前の行の末尾がぶら下げた「、」「。」なら、その前の字と約物をまとめて下ろす(幅を確かめたうえで)。
- どちらにしても、テストを 1 件足す。

### M3(Major): 余白が約物の幅とほぼ同じとき、check は通るのに build の lint(svg-lint の containerOverflow)が失敗する
- ぶら下げてよい条件は `curWidth + w <= maxWidth + hang`(`hang = padX`)である。そのため、約物の送り幅が枠の線の内側の縁(線の太さの半分は 1.25px)まで届いてよいことになる。lint は、文字の箱が枠から出ているかを、許容 3px で測る。
- 再現: `diagram({theme:'blue', title:'t', width:400}).add(box({title: 'あ'.repeat(22) + '、いいいいいい。', padX: 15}))`(title は 15px)。
  - 1 行目は「あ×22、」で、ぶら下がる(行の幅を 15px 越える)。
  - `checkDiagram` の findings は空。
  - `geometryChecks(svg).containerOverflow` は `[{"txt":"ああ…あ、","over":4}]`。ADR 0120 の背景に書いたとおり、build はこれで失敗する。
  - 同じ条件で padX が 16 と 20 なら、何も出ない。
- 起きる範囲: 既定の padX 20 と既定の roles(title 15、body 14)では起きない。padX を約物の幅から 1px 以内(たとえば title で 15、body で 14)にした箱で起きる。ADR 0120 が無くそうとしている「check は通るのに build で落ちる」食い違いを、新たに作っている。
- 直し方: ぶら下げてよい幅を、線の太さの半分と lint の許容を引いたものにする。たとえば `hang = max(0, padX - 枠線の半分 - 余裕)`。ADR の「余白に収まるなら」も、その幅で書く。境目(padX = 約物の幅、約物の幅 + 1)のテストを足す。

### M4(Major): 中央揃え・右寄せでは約物がぶら下がらず、行全体が左へずれる(左のアイコンに文字が寄る)
- 文字を置く位置(`runLineOrigin` と inventory の `wrappedText`)は、行の幅(ぶら下げた約物を含む)で揃える。
  - 右寄せでは、約物が右の縁にそろう(ぶら下がらない)。その代わり、行の頭が左へ最大で約物 1 字分出る。
  - 中央揃えでは、行が約物の半分だけ左へずれる。
- ADR の文言は「枠の内側の余白にぶら下げ」で、この見た目と合わない。banner は既定が中央揃えなので、この影響を受ける。
- 再現 1(左のアイコンと右寄せ):
  - 入力: `diagram({theme:'blue', title:'t', width:409}).add(box({title: 'あ'.repeat(19) + '、いいいいいい。', icon:'key', align:'right'}))`
  - 鍵のアイコンは x 40〜72。本文の頭は、本来 84 から始まる(ICON_INDENT 44)。
  - 1 行目は text-anchor=end、x=369 で、幅 300 なので、頭は 69 になり、アイコンの右端 72 より左に入る。PNG では字の左の余白があるので、アイコンとほぼ接する(間はおよそ 1px。本来は 12px)。
  - 2 行目の「。」と、1 行目の「、」が右の縁にそろう。
  - checkDiagram と geometryChecks はどちらも何も出さない(inventory はアイコンを持たない)。
- 再現 2(番号と右寄せ): `box({title: 同じ文, step: 1, align: 'right'})`、width 405。番号の丸が 15px 左へ動き、左の縁は枠の線から 3.75px の所に来る。
- 直し方(どちらか):
  - (a) いちばん小さい直し: ぶら下げを左寄せの run だけにする(`layoutBoxLike` で、align が left のときだけ padX を渡す。`badgeAbove` と `placeStepIcons` も同じにする)。ADR に「左寄せのときだけ」と書く。
  - (b) 行ごとに、ぶら下げたかどうかを持たせる。emit・inventory・titleW・PPTX が、行の幅から約物の幅を引いて揃える。
- 中央揃え・右寄せのテスト(行の頭が indent より左に出ないこと)を足す。

### m1(Minor): ADR 0120 の D2 の中で、まだ食い違う文がある
- D2 の見出しは「行末の約物をぶら下げない」のままである。D2 の最後の段落も、「行の幅を越えて前の行に残すこと(ぶら下げ)は、すべての部品でやめる」と、例外なしに言い切っている。
- 新しい段落は「D2 の一部を改める」と書いているが、その後ろに置いたこの段落が、新しい段落を打ち消して読める。
- 直し方: この 2 か所に「(「、」「。」を余白にぶら下げる場合を除く。下の段落)」を足す。

### m2(Minor): PPTX の文字の箱は、ぶら下げた行を入れられる幅になっていない
- PPTX の文字の箱の幅は、内容の幅 + `WRAP_SLACK_PX`(10px)である(`lib/pptx/shapes.ts` の `slackInsets`)。ぶら下げた行は、内容の幅 + 約物 1 字(14〜15px)で、これを越える。
- テンプレートの `defaultTextStyle` に `hangingPunct="1"` があるので、PowerPoint も約物をぶら下げ、折り直さないと見込める。ただし、実機では確かめていない。
- 右寄せでは、SVG と PowerPoint で見た目が分かれる。SVG では約物が右の縁にそろい(M4)、PowerPoint では外へぶら下がる。
- 直し方: 実機の PowerPoint で、immunity-map と同じ行が折り直されないことを確かめる。確かめられないうちは、shapes.ts の `shortcut:` コメントに書いておく。

### m3(Minor): テストが `wrapStyledAtoms` を単体で見る 6 件だけである
- 次の 4 点を固定するテストがない。
  - 統合: `layoutBoxLike` が box と banner に padX を渡し、caption に 0 を渡すこと。
  - `broken`: 空白で折ったすぐ後の「、」はぶら下げないこと。
  - indent を持つ run: アイコンや番号があるとき。
  - M2 から M4 の場合。
- golden の immunity-map の 1 図だけでは、仕組みが黙って壊れても気づけない。

### n1(nit): swimlane の段の箱では、ぶら下げが働かない
- swimlane の段の箱は既定の `padX` が 12 で、約物(14px 以上)の幅より狭いので、実際には一度もぶら下がらない。
- ADR の規則(「約物の幅がそれより広ければ送る」)のとおりなので、誤りではない。ADR の「箱(`box`・`card`・行の中の箱)」と並べて、swimlane の段の箱は実際には対象外になると書いておくと、読み手が迷わない。

### n2(nit): ぶら下げる条件を 1 行に詰めすぎている
- `wrap.ts` の `if (!broken && unit.length === 1 && HANGS.has(...) && ... ) { ...; continue; }` は 1 行に条件が 5 つある。
- 名前を付けた const(例: `const hangs = ...`)に分けると、M2 と M4 の直しを入れやすくなる。

## 問題がなかったこと
- `node --test test/wrap*.test.ts test/layout*.test.ts`: 83 件すべて合格。
- phrase・bunsetsu・char のどの mode でも、次の動きは同じだった。
  - 閉じ括弧「）」と「。」」は今まで通り送る。「、、」も送る。
  - 2 つの行が続けてぶら下がる場合は正しく折る。
  - ぶら下げた直後の「（」は次の行の頭に来る。
  - 英字の語の後ろの「、」も、空白(行に入った空白)の後ろの「、」もぶら下がる。
- 漢字の続き(phrase): まとまりごと送る場合は、ぶら下げより前に決まり、影響を受けない。
- 左寄せで padX 20 の箱: ぶら下げた約物の送り幅は、最大で枠の内側 5px 手前に止まる。geometryChecks は何も出さない(PNG でも確かめた)。
- `layoutBoxContent` の他の呼び出し元(cloud・image・comic の `wrapStyledAtoms`)は hang を渡さない。ADR の「余白の無い部品はぶら下げない」と合う。
- 次のものは hang の影響を受けない: `badgeAbove` と `placeStepIcons`(箱を置くときと同じ padX を渡す)、`nowrapOverflow` と stat の fit(nowrap の run は折らない)、`layout-grid` の 1 語の幅の検査(語ごとに測る)。

## 判定
converged: no(Blocker 0 / Major 4 / Minor 3 / nit 2)
