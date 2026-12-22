# PR #581 レビュー (Opus, round 1)

対象: feat/board-same-side-error @ 84a985dd531a93dd9c8ad9fdf434a2fb0d096632(main の取り込み c3e7121b、取り込んだ main は d61d14f6 = 現在の origin/main)。元の実装コミットは c112afe4。仕様: Issue #580。設計: ADR 0092 の D3(U2)と、末尾のオーナーの決定 3・4。

## 結論

収束(Blocker・Major なし)。Minor 3 件と nit 2 件は、直すことを勧める。

実装は ADR D3 のとおりです。
- `straight`・`elbow`・`route` 省略のいずれも、両端が同じ側なら `links[i].route` で断ります。
- 片方の側だけ書いた場合も、配置から補った側で判定します。
- group とその子孫を結ぶ矢印は対象にしません。
- `via` の誤りが出るときは、D3 を重ねません。
- 勧める `loop-*` は、U1 の `loopSpan` と同じ判定で決めます。

main を取り込んだあとも、リポジトリにある board の spec に新しい誤りは出ません(偽陽性 0 件)。

## 前回

なし(round 1)。

## 確かめたこと

- **PR の本当の差分**
  - `git diff origin/main...HEAD` と `git diff origin/main HEAD` は一致しました(取り込んだ main が現在の main の先端)。
  - 衝突した 4 ファイルを確かめました。board の説明・SKILL.md・テストは、元のコミット c112afe4 の変更に main の新しい文面を足しただけで、main 側の変更は落ちていません。
  - `node scripts/schema.ts` を流し直しても差分は出ません。
- **型・lint・テスト**
  - `pnpm -s typecheck` と `pnpm -s lint` は成功しました(lint の警告は既存のもの)。
  - board を含むテスト 6 ファイル(`spec-board`・`spec-board-loops`・`spec-source-locations`・`bundled-icons`・`placeholder-rules`・`spec`)は 242 件すべて成功しました。
- **偽陽性の走査**
  - `"board"` / `'board'` と `fromSide` を全体で grep し、対象を洗い出しました(`node_modules`・`spikes` を除く)。
  - 2026-12-10 以降に main へ入ったものを含め、次を `validateSpec` / `validateDeck` で検証しました。
    - README の board の JSON 2 件(部品だけの断片は spec に包んで検証)
    - `examples/narrow-board.json`
    - カタログの例 3 件(テストで描画まで確認)
    - 上のテスト群
  - 新しい誤りは 0 件です。skills/references と docs/ の手引きに board の JSON はありません。`spikes/sketch/*.ts` は `specToDiagram` を直接呼ぶので、検証を通りません。
- **境界の手試し**(`validateSpec` に直接入れた)
  - 斜めの `right/right` は D3 になります → m1。
  - 別の group にいるいとこどうしの `top/top` は D3 になり、側を省く案内に従うと通ります。
  - 側が不正な値(`middle`)のときは、スキーマの誤りだけが出て、D3 は重なりません。
  - `['a a','b .']` の `right/right` は `loop-side` の左を勧めます → m2。従うと検証は通り、描画で「左の余地が足りない」誤りが出ます。余地の誤りは D2 の別の直し方なので、許す範囲です。
  - スタックの group の `bottom/bottom` は `loop-side` を勧めます。
  - 兄弟の group どうしの `top/top` は `loop-under` を勧めます。
  - 同じ link を 2 度書くと、両方に D3 が出て、重複の誤りも出ます(許せる範囲)。
  - 1 列の `left/left` は `use loop-side` を勧め、書いた側を活かします。
- **変異**
  - PR の 3 つ(`straight` を外す、包含の除外を外す、`via` の抑止を外す)は、PR に書かれたとおり落ちます。
  - `loopSide === side` のときの文に「omit fromSide and toSide」を足すと、`a board straight link ...` が落ちます。
  - 補う側の判定を `||` から `&&` にすると 2 件落ちます。
  - 書いた側を優先する条件を消すと、何も落ちません → m3。
- **バンドル**
  - `pnpm build && node scripts/check-package-bundles.ts` は、main を取り込んだあとの head で exit 0 でした(Vite `./spec` は 1,788,461 bytes)。
  - PR 本文の超過の表は、取り込み前の数字です → n2。

## 指摘

### m1. 斜めに並ぶ 2 つの箱では、「側を省く」案内に従うと別の誤りになる

- **根拠**: `areas: ['a .', '. b']` で a→b を `fromSide: 'right', toSide: 'right'` にすると、次の誤りが出ます。

  ```
  parts[0].links[0].route: both ends use the same side (right): omit fromSide and toSide, or choose different sides
  ```

  案内どおり側を省くと、次の誤りに変わります。

  ```
  parts[0].links[0].fromSide: is needed: their areas sit diagonally (...). Write fromSide and toSide
  ```

  ADR D3 は「無ければ側を省くか別の側にする」と書きますが、省けない配置で省くことを勧めると、一往復むだになります。
- **直し方**:
  - `sameSideFix` で、`sidesOf(a, b, containers)` が文字列を返す(省くと側が決まらない)ときは、`choose different sides`(例: `write sides that face each other`)だけを返す。
  - 斜めの `right/right` で、この文になることを確かめるテストを 1 件足す。

### m2. 左の `loop-side` を勧める文が、自分と食い違い、U1 とも揃わない

- **根拠**: `['a a','b .']` の `right/right` では、案内が `use loop-side and omit fromSide and toSide, then set fromSide to left` になります。「省いて、それから書け」という食い違った言い方です。同じ場面で U1 の `planLoop` は `use loop-side with both ends on left` と言います(`board-definition.ts` の `fix`)。Issue は「U1 の board の誤りの文に合わせる」としています。
- **直し方**: `loopSide === 'left'` の文を `use loop-side with both ends on left` にし、テストの正規表現を合わせる。右と `loop-under` は今の `use ... and omit fromSide and toSide` のままでよい。

### m3. 「書いた側に合う `loop-*` を優先する」ことを、どのテストも押さえていない

- **根拠**:
  - `sameSideFix` の `side !== 'top' && spanAt?.(side) ? side : ` を消すと、`LOOP_SIDES.find(...)` だけが残ります。こうしても、`spec-board` と `spec-board-loops` の 35 件はすべて通ります。
  - 違いが出るのは、たとえば 1 列(`['a', 'b']`)の `left/left` です。今の実装は `use loop-side` と答え、書いた左を活かします。変異体は `use loop-side and omit fromSide and toSide` と答え、右へ回してしまいます。
- **直し方**: `['a', 'b']` の `fromSide: 'left', toSide: 'left', route: 'elbow'` が `/use loop-side$/` になることを、`a board same-side link offers ...` に 1 行足す。

### n1. ADR 0092 の記述が、実装後の状態とずれている

- **根拠**:
  - 状態の行の「U2 / D3 は Issue #580」は、U1 の書き方(「PR #571」)に揃えるなら、PR #581 にする。
  - 「確かめていないこと」に「D2・D3 の実装」が残っている。
  - D3 の「影響の数」は「`examples/` には無い」としているが、main には今 `examples/narrow-board.json` がある(検証は通る)。
- **直し方**: 状態の行を PR #581 にし、「確かめていないこと」から D3 の実装を外し、「影響の数」に `examples/narrow-board.json` も 0 件と足す。

### n2. PR 本文のバンドルの表が、取り込み前の数字のまま

- **根拠**: 本文は Vite `./spec` の 631 bytes 超過と、`test (1/3)` の停止を書いています。main を取り込んだ head では、`pnpm build && node scripts/check-package-bundles.ts` が exit 0 で、超過はありません。
- **直し方**: 本文のバンドルの節と CI の節を、取り込み後の結果に書き換える。
