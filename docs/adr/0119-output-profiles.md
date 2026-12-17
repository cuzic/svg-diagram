# ADR 0119: 出力先ごとの能力の定義(output profile)— 出す側と受ける側の許可リストを 1 つのデータから作る

- 状態: 提案(設計のみ。実装は U0・U1 から)。Opus のレビュー 1 巡目を反映(`0119-opus-review-round1.md`)
- 日付: 2026-12-17
- 基点: `main`(f64e729c)
- 関連: ADR 0007(ports。フォントは外から渡す)、ADR 0031(中核に I/O を置かない)、ADR 0045(ブラウザ入口)、ADR 0056(デッキの配信。`lib/present/svg-allow.ts` の許可リスト D3)、ADR 0027・0054・0055(PPTX)、ADR 0100(resvg で PNG)、ADR 0103・0105・0118(輪郭にした文字)
- 範囲: core(このリポジトリ)と、core を同梱する MCP サーバー(svg-diagram-mcp-plugin)の両方。後者の変更はそのリポジトリの PR で行い、ここでは何をするかだけを決める

## 背景

### 同じ種類の不具合が 2 回起きた
MCP サーバーは core の `svg-diagram/spec/edge` で図を描き(文字はグリフの輪郭にする)、SVG をビューア(MCP Apps のウィジェット、`widget/widget.html`)に渡す。ウィジェットは図を表示する前に、自前の許可リスト(`ALLOWED` 要素 14 個・`ATTRIBUTES` 属性 47 個と値の検査)で確かめ、1 か所でも外れた図は丸ごと捨てて、ツールの返答文だけを出す。

| 事例 | core が出したもの | ウィジェットの許可リスト | 見え方 |
|---|---|---|---|
| plugin PR #20 | 番号の丸 `<g data-badge="">`(core に足された機能) | `data-badge` がない | 手順の図が出ず「The figure is fine」だけが赤字で出る |
| plugin issue #42(PR #46 で修正中) | 絵文字 `<text x y font-size font-family="Apple Color Emoji, …">📦</text>`(`outlineText({liveEmoji: true})`。文字は輪郭、絵文字だけは見る人の絵文字フォントで描く) | `text` がない | 絵文字が 1 つでもある図が全部出ない |

どちらも、**出す側(core)と受ける側(ウィジェットのサニタイザ)が「許される SVG」を別々に持っていて、ずれた**ことが原因である。ずれは使われて初めて見つかった。

### 許可リストはすでに 3 か所に、別々にある
1. `lib/present/svg-allow.ts`(core。ADR 0056 D3): デッキの配信が受け取るスライドの許可リスト。広い(`text`・`style`・グラデーション・フィルタ・`<image>` の data URL も通す)。XML を自前の厳しいトークナイザで読む。
2. `widget/widget.html` の `ALLOWED` / `ATTRIBUTES`(plugin): 狭い。`DOMParser` で読む。静的なファイルで、Worker が Text モジュールとして import し(`wrangler.jsonc` の `rules`)、`resources/read` でそのまま返す。
3. `test/spec-edge.test.ts` の `WIDGET_ELEMENTS`(core のテスト): 2 の**要素だけ**を手で写したもの。属性は写していない。カタログの例には絵文字がない。だから #20(属性)も #42(絵文字)も、core のテストでは見つからなかった。

### いま core が出すものを測った(この ADR を書くときに、一度だけ)
カタログの全部品の例(67 種)を `renderSpecEdge` と本物の HarfBuzz で描き、2 の許可リストと比べた。

- `appearance: 'light'`: 全部通る。
- `appearance: 'auto'`: 67 種すべてに `<style>`(明暗の `@media`)が出て、2 では捨てられる。spec のスキーマは `'auto'` を受け(`lib/spec-schema.ts`)、plugin の `src/` には `appearance` も `lightSideOf` も出てこない。つまり **`auto` の図は今もウィジェットで捨てられているはずの、まだ報告のない同じ種類の不具合**である(本番での再現は未確認)。この ADR を待たずに、plugin で `lightSideOf` を当てれば直る(別の PR)。
- 部品のラベルに絵文字を入れると、#42 の形の `<text>` が出る。

### 出力先は MCP のウィジェットだけではない
| 出力先 | 文字 | 絵文字 | いまの扱い |
|---|---|---|---|
| ブラウザ・文書への埋め込み(`build` の SVG) | `<text>` のまま(見る人のフォント) | `<tspan class="emoji">` | 制約なし |
| デッキの配信(ADR 0056) | 輪郭 | `<text>`(liveEmoji) | 1 の許可リスト |
| MCP ウィジェット(ChatGPT・Claude) | 輪郭 | `<text>`(liveEmoji) | 2 の許可リスト |
| M365 Copilot | 同上(同じウィジェットを指す) | 同上 | **未確認**(下記) |
| PPTX(`pptx` / `pptx/edge`) | 図形はネイティブの文字。図として入れる絵は輪郭 | ネイティブはシステムの絵文字フォント、絵は `<text>` | `lib/pptx/svg-shapes.ts` が読める形だけネイティブにし、残りは絵(SVG + PNG の予備) |
| PNG(resvg。`preview`・`site --png`) | 輪郭か、渡したフォント | `lib/emoji-color.ts` が COLR の層を `<path>`、CBDT/sbix を `<image>` に描き直す | 制約なし |

### M365 Copilot について分かっていること(未確認として扱う)
宣言型エージェントの API プラグイン(`ai-plugin.json` v2.4、`RemoteMCPServer`)。ツールの定義はパッケージに固定され(`mcp_tool_description`)、Copilot は `tools/list` を読まない。だからツールの引数を変えるとパッケージの作り直しが要る。`render_diagram` などは `_meta.ui.resourceUri`(ウィジェット)を持つが、**Copilot が実際にウィジェットを表示するのか、画像・Adaptive Card・文字のどれで見せるのかは確かめられていない**。要素ごとに壊れる例も、Copilot 側の CSP・大きさ・時間の制限も分かっていない。試験はツールの呼び出しの手前で止まっている(古いパッケージでのトークン取得の失敗、管理者が公開したエージェントで関数が 0 個と読まれる。公開の報告と同じ症状)。サーバー側の CPU 時間の上限(`cpu_ms`)はどのクライアントにも効く。

## 決定

### D1: 出力先の能力を、1 つの型のデータ(profile)として core に置く
`lib/profiles/` に置き、`svg-diagram/profiles` として公開する。**データの部分は副作用も import もない純粋な定数**(`as const`、JSON に直せる値だけ。関数・`RegExp` オブジェクトは持たない)。Worker・ブラウザ・Node のどこでも読める。

```ts
/** 値の規則。種類はすべて名前付きの正規表現(PATTERNS)で、解釈器はそれをコンパイルするだけ(D2)。 */
type ValueRule =
  | {kind: 'pattern'; name: PatternName}   // PATTERNS の 1 つ(number・length・paint・fragment・font-family …)
  | {kind: 'enum'; values: readonly string[]}
  | {kind: 'plain'}                        // 何でもよいが、url(#id) 以外の url( と、バックスラッシュは拒む(今のウィジェットの既定・svg-allow の既定)
  | {kind: 'free-text'};                   // aria-label など、人が読む語。url( を見ない

/** 正規表現の文字列。アンカーなし。解釈器が ^(?:…)$ で包み、'u' フラグでコンパイルする。後読み・後方参照は使わない。 */
const PATTERNS = {number: '…', length: '…', paint: '…', fragment: '…', fontFamily: '…'} as const;
type PatternName = keyof typeof PATTERNS;

interface ElementRule {
  attrs: Readonly<Record<string, ValueRule>>;   // この要素に許す属性
  /** false なら globalAttrs を受けない(PR #46 の <text> は id・transform・aria-* を持てない)。既定 true。 */
  inheritGlobal?: boolean;
  parents?: readonly string[];                  // 置ける親(なし = どこでも)
  /** text: 文字ノードだけ(要素・コメント・CDATA・処理命令は不可)。mixed: 文字と、許した子要素。css: <style> の中身。 */
  content: 'elements' | 'text' | 'mixed' | 'empty' | 'css';
}

interface OutputProfile {
  id: 'deck-serve' | 'mcp-widget' | 'm365-copilot';   // 二つ目の使い手が出たら足す(下記)
  /** verified: 実物で確かめた。unverified: 推定で、aliasOf の先のデータをそのまま使う。 */
  status: 'verified' | 'unverified';
  aliasOf?: OutputProfile['id'];
  svg: {
    elements: Readonly<Record<string, ElementRule>>;
    globalAttrs: Readonly<Record<string, ValueRule>>;
    attrPatterns: readonly string[];            // data-* など、属性名の規則
    styleElement: 'none' | 'media-only';        // <style>。media-only は解釈器の固定のコード(今の cssProblems)を指す名前
    styleAttr: 'none' | 'media-only';           // style=""
    images: 'none' | 'data-png-jpeg';
  };
  /** 出力時の変換の方針(D3)。 */
  text: 'live' | 'outline';
  emoji: 'live-text' | 'color-glyph' | 'outline-mono' | 'forbid';
}
export const PROFILES: Readonly<Record<OutputProfile['id'], OutputProfile>>;
export const PROFILE_HASHES: Readonly<Record<OutputProfile['id'], string>>;   // D5
```

- 名前は**受ける側の部品**で付ける(`mcp-widget`)。ChatGPT と Claude は同じウィジェットを表示するので、別の profile にしない。ホストの名前は D6 で profile に対応させる。
- `m365-copilot` は `aliasOf: 'mcp-widget'`、`status: 'unverified'` で始める(D7)。
- `deck-serve` は ADR 0056 の `svg-allow.ts` の中身をこの形に移したもの(U4)。
- **いま作らないもの**: ブラウザ・文書への埋め込み(制約なし)、`png-resvg`、`pptx-picture` の profile と、`fonts`・`limits` の欄。どれも今は検査する相手がいない。二つ目の使い手が出たときに足す(未決の問題 4)。

### D2: 検査器は 1 つの解釈器で、データだけを profile ごとに変える。安全の床はコードに固定する
`checkSvg(svg, profile): SvgCheck` を `lib/profiles/check.ts` に置く。ADR 0056 の `checkSlideSvg` の厳しいトークナイザをそのまま使い、要素・属性・値・親・中身の判定だけを profile のデータで行う。`checkSlideSvg(svg)` は `checkSvg(svg, PROFILES['deck-serve'])` の別名として残す。違反は `{where, what, rule: 'profile/<id>'}`(`where` は ADR 0056 と同じ要素の道筋とオフセット)。

**データでは緩められない床**を、core の `checkSvg` とウィジェットの両方に**コードで**持つ。データを 1 か所誤って広げても、core とウィジェットが同時に危険な側へ広がらないようにするためである。

- 根は `svg`。名前空間は SVG だけ。名前空間付きの要素・属性は不可
- `on*` の属性は不可
- 禁止の要素(今の `svg-allow.ts` の `FORBIDDEN`: `script`・`foreignObject`・`a`・`iframe`・`animate`・`set`・`feImage` など)は、データに書いても不可
- `href` / `url()` は `#id` だけ。`data:image/png|jpeg;base64` は `<image>` だけで、`images: 'data-png-jpeg'` のときだけ
- `PATTERNS` は `u` でコンパイルできなければ、その profile 全体で拒む(fail closed)

### D3: 範囲外の表現は、描画の中で変換する。変換できないものは問題にする
profile は `renderSpecEdge(spec, engine, {profile})`(と `pptx/edge` の絵、`present` のスライド)に渡し、次の段で使う。段 2・3 は今の `renderEdgeResult`(`lib/spec-edge-core.ts`)の中の `outlineText` の呼び出しを、profile で分けるだけである(輪郭にしたあとでは `live` に戻せないので、後段の `applyProfile` にはしない)。

| 段 | 条件 | 変換 | 既存の部品 |
|---|---|---|---|
| 1 明暗 | `styleElement: 'none'` で `appearance: 'auto'` | 明るい側だけにする(`notes` に 1 行) | `lightSideOf`(`lib/appearance-auto.ts`、spec/edge で公開済み) |
| 2 文字 | `text: 'outline'` | `<text>` をグリフの輪郭にする。字の欠けは今までどおり `missingIssues` | `outlineText`(`lib/svg-outline.ts`)。フォントは port(`OutlineFont`) |
| 3 絵文字 | `emoji: 'live-text'` | 絵文字だけ `<text font-family="…emoji…">` で残す | `outlineText({liveEmoji: true})`。幅は `EMOJI_EM`(`lib/emoji-edge.ts`) |
| | `emoji: 'color-glyph'` | COLR の層を `<path>`、ビットマップを `<image>` にする | `lib/emoji-color.ts`(いまは Node の HarfBuzz に結び付いている。port に分ける) |
| | `emoji: 'outline-mono'` | 単色の絵文字フォントの輪郭にする | `outlineText` に絵文字フォントの `OutlineFont` を足すだけ |
| | `emoji: 'forbid'` | しない | 問題 `profile/emoji`(どの語のどの絵文字か) |
| 4 検査 | 常に | しない | `checkSvg(svg, profile)`。外れたら問題 `profile/<id>` |

- 段 4 で外れたら、**サーバーは図を返さずに問題として返す**(`isError`、どの要素・属性か)。最新の URI のウィジェット(D5)では、サーバーが通したものをウィジェットが捨てることは起きない。キャッシュされた古いウィジェットでは起こりうる(未決の問題 3)。
- 変換は profile が許していない表現だけに当てる。許されている表現(`mcp-widget` の絵文字の `<text>`)は変えない。
- PPTX のネイティブの文字は `lib/pptx/` が DrawingML で書くもので、この ADR の対象外。

### D4: ウィジェットは profile のデータを、サーバーから注入されて読む(単一の情報源)
ウィジェットの `ALLOWED` / `ATTRIBUTES` / `PAINT` などの**手書きの一覧を消す**。

1. `widget.html` に `<script type="application/json" id="profile">__SVG_DIAGRAM_PROFILE__</script>` を置く。
2. Worker は `resources/read` でウィジェットを返すとき、同梱した core の `PROFILES['mcp-widget']` を JSON にして置き換える。`WIDGET_HTML` はすでに Text モジュールとして import している文字列なので、ビルドの段は要らない(置き換えは isolate ごとに 1 回)。置き換えは `split(placeholder).join(json)` で行う(`String.replace` の置き換え文字列では `$'` などが特別な意味になり、正規表現の文字列を含む JSON で HTML が静かに壊れる)。JSON の中の `<` は Unicode エスケープ(バックスラッシュと `u003c`)にして、`</script>` で閉じられないようにする。
3. ウィジェットの `parseSafe` は、そのデータを読む汎用の解釈器と、D2 の固定の床になる。読み方は `DOMParser` のまま(実際に描くブラウザの読み方で確かめるのが二重の守りの意味)。プレースホルダが残っている・`JSON.parse` に失敗する・形が合わない・`PATTERNS` がコンパイルできない、のどれでも**全部の図を拒む**(fail closed)。
4. **ウィジェットだけの追加の制限**は残してよい(データでなくコードで)。今あるもの: `id` がウィジェット自身の部品の id と重ならないこと(`!(value in ELEMENTS)`)。追加の制限は拒む方向にだけ働き、D5 の契約 (a) を破らないことをテストで保つ。

### D5: ずれたらテストが落ちる(core・plugin の両方)
二つの解釈器(core のトークナイザと、ウィジェットの `DOMParser`)は、悪意のある入力では同じ判定にならない(トークナイザは DOCTYPE・`--` を含むコメント・`g` の中の文字も拒むが、`DOMParser` は要素と属性しか見ない。属性値の正規化も違う)。だから契約を 2 つに分ける。

- **(a) 正しい例**: core が `profile` のもとで出し、`checkSvg` が通すものは、必ずウィジェットも通す。
- **(b) 悪い例**: 危険なもの(共有コーパスの「拒むべき SVG」)は、どちらも拒む。拒む理由までは一致させない。

テスト:
- **core の適合テスト**(`test/profiles-conformance.test.ts`): カタログの全部品の例を、`appearance: 'light'` と `'auto'`、ラベルに絵文字を足したもの、の 3 通りで描き、`mcp-widget` で `checkSvg` が通ること。core に新しい要素・属性を出すコードが入ると、ここで落ちる。直し方は (i) profile に足す、(ii) D3 の変換を足す、のどちらか。`test/spec-edge.test.ts` の `WIDGET_ELEMENTS` は消す。
- **core の共有コーパス**: `svg-diagram/profiles/fixtures` に、profile ごとの「通すべき SVG」(適合テストの出力の抜粋)と「拒むべき SVG」(PR #46 の悪い例: `<text onclick>`、`font-family` の `url(`、`title` の中の `<text>` など。D2 の床の各項目)。
- **core のハッシュ**: 各 profile のデータの正規化した JSON のハッシュを `PROFILE_HASHES` に書き、テストで計算し直して比べる。データを変えて記録を直さなければ落ちる(手で上げる版番号の上げ忘れを防ぐ)。`PATTERNS` は全部 `u` でコンパイルできることもここで確かめる。
- **plugin のテスト**:
  1. **配信された**ウィジェットの HTML(`resources/read` の結果)から JSON を取り出し、`PROFILES['mcp-widget']` と deep-equal であること。
  2. `widget.html` に要素名のリテラル(`'polyline'`・`'marker'` など、`mcp-widget` の要素名)が出てこないこと。
  3. 実ブラウザ(`test/widget-browser.test.ts`、Chromium)で、共有コーパスについて契約 (a) と (b)。ギャラリーの全図 × 絵文字(PR #46 のテスト)も残す。
  4. `widget-profile.lock` に書いたハッシュと、同梱した core の `PROFILE_HASHES['mcp-widget']` が同じこと。違えばウィジェットの URI を上げて lock を直す。
- Chromium だけで試すので、WebKit(ChatGPT の iOS 版)や WebView2 の `DOMParser` の違いは見えない(制約として残す)。

**URI を上げる規則**: ChatGPT は URI が変わるまで古いウィジェットを使い続ける(PR #46 で `widget-v6.html` に上げた理由)。データを**広げた**ときは必ず上げる(古いウィジェットが新しい出力を捨てる)。狭めただけなら、上げなくても古いウィジェットは新しい出力を通す。古い URI(Copilot のパッケージに固定したもの)も最新のウィジェットを返す、という今の決まりは変えない。

### D6: 呼び出し側は出力先の名前だけを渡す。既定はホストから決める(U5)
- 引数がなければ、plugin がすでにログに出している `hostOf(headers)`(`src/log.ts`)で決める。ヘッダの推定で偽れるが、**profile の選択は見た目の再現の度合いを決めるだけで、安全を決めない**(安全は D2 の床とウィジェットの検査)。

| host | 決め方 | 既定の profile |
|---|---|---|
| `copilot` | `x-microsoft-ai-conversationid` ヘッダ | `m365-copilot`(いまは `mcp-widget` の別名) |
| `chatgpt` | User-Agent に openai / chatgpt | `mcp-widget` |
| `claude` | User-Agent に anthropic / claude | `mcp-widget` |
| `browser` / `other` | それ以外 | `mcp-widget`(知っている中で一番狭いもの) |

- いまはどのホストも同じ profile になるので、この表が意味を持つのは `m365-copilot` が別名をやめたときである。だから U5 は U6 の結果を待つ。
- Copilot はツールの定義を固定するので引数を渡せない。既定がヘッダで決まるので、パッケージを作り直さずに profile を変えられる。
- ChatGPT・Claude には `target?: 'mcp-widget' | 'm365-copilot'` の引数を足してよい(`tools/list` で届く)。profile の中身は引数にしない。
- **`include_svg` の添付は別に扱う**。今は同じ SVG を添付とウィジェット(`_meta`)の両方に使っている(`src/tools.ts` の `answer`)。添付をウィジェットの profile 以外で描きたくなったら、添付用にもう 1 回描く(ウィジェットに `_meta` で渡すものは常にウィジェットの profile)。
- ログの 1 行に `profile=<id>` を足す(`host=` の隣)。
- Claude Code のようにウィジェットを持たないクライアントも User-Agent では `claude` になる。今は害がない(どれも同じ profile)。

### D7: 「未確認」を状態として持つ
`status: 'unverified'` の profile は、データは `aliasOf` の先を使い、適合テストも別名の先と同じに通す。`verified` にする PR は、次のチェックリストの各項目の結果(どのクライアントで・いつ・何を見たか。画面写真は架空のデータの図で)をこの ADR に追記する。

`m365-copilot` のチェックリスト(初版):
1. ツールの呼び出しが届き、`host=copilot` のログが出る(関数 0 個・トークン取得の失敗が解けていること)
2. 返答がウィジェットで表示されるか、画像・Adaptive Card・文字のどれで出るか
3. ウィジェットで表示されるなら、絵文字の `<text>` がそのまま描かれるか(`mcp-widget` の前提が成り立つか)
4. ウィジェットの iframe の CSP(`data:` の画像、`<style>`)と、WebView の `DOMParser` の違い
5. 返せる SVG の大きさと、応答を待つ時間の上限(サーバーの `cpu_ms` とは別)

2 の結果が「画像」なら `m365-copilot` は別名をやめ、`text: 'outline'`・`emoji: 'color-glyph'` か `'outline-mono'` の独自の profile にする(絵文字のフォントが Worker に要る。未決の問題 2)。

## 段階(各段で出荷できる。小さいものから)

前提: plugin PR #46(`<text>` を許す)がマージされていること。U1 のデータはそのウィジェットを写すので、#46 がレビューで変われば最初からずれる。

| 段 | どこ | 内容 | 出荷したときに変わること |
|---|---|---|---|
| U0 | plugin | `appearance: 'auto'` の図に `lightSideOf` を当てる(背景の既知の不具合。この ADR の仕組みを待たない) | `auto` の図がウィジェットに出る |
| U1 | core | `lib/profiles/`: 型・`PATTERNS`・`PROFILES`(`mcp-widget` = #46 のウィジェット、`m365-copilot` = 別名)・`PROFILE_HASHES`・`checkSvg`(D2 の床を含む)・共有コーパス。`svg-diagram/profiles` を公開。適合テスト(この段では変換なしで `light` と絵文字の 2 通り)。`WIDGET_ELEMENTS` を消す。リリースして tgz を作る | core が widget に合わない出力を足すと core のテストで落ちる |
| U2 | plugin | U1 の tgz で同梱し直し(`chore/vendor-core`)、ウィジェットに profile を注入(D4)、手書きの一覧を消す、D5 の plugin のテスト、lock、URI を上げる | 許可リストの情報源が 1 つになる |
| U3 | core | 描画に profile を渡す(D3 の段 1・2・3 の `live-text` と `forbid`・4)。`renderSpecEdge(spec, engine, {profile})`、`pptx/edge` の絵。適合テストに `auto` を足す | サーバーが合わない図を問題として返す |
| U4 | core | `svg-allow.ts` を `deck-serve` の profile に移す(既存の `present-svg-allow` テストと、`deck-*` のテストが同じ判定)。CLI `svg-diagram lint --profile <id>` | 許可リストの写しがなくなる |
| U5 | plugin | `hostOf` からの既定、`target` 引数、ログの `profile=`(U6 で `m365-copilot` が別の中身になってから) | 出力先ごとに違う変換ができる |
| U6 | 両方 | `m365-copilot` のチェックリストを実物で確かめ、結果で別名をやめるか決める | Copilot の扱いが推定でなくなる |
| U7 | core | 必要になったら `color-glyph` / `outline-mono` を Worker で(`emoji-color.ts` を port に分ける) | 絵文字を `<text>` で出せない先にも絵文字を出せる |

**U1 と U2 は続けて出す**。U1 だけでは core の中で写しが 1 つ減って 1 つ増えるだけで、ウィジェットとのずれは U2 で初めて防げる。U2 まで出れば、#20・#42 の種類のずれは起きなくなる。U3 以降は、合わない先に何を出すかの話である。

## 検討した案

- **A. ウィジェットの許可リストを広げる(PR #46 のやり方を続ける)**: その場の修正としては正しく、U1 のデータはそれを写す。ただ、次に core が足すものでまた同じことが起きる。
- **B1. plugin のビルドで `widget.html` を生成する**: 静的なファイルを作る段が要り、生成物をコミットするか、`wrangler dev` との順序が増える。D4 は import 済みの文字列を置き換えるだけで同じことができる。
- **B2. core の `checkSvg` をウィジェットに束ねる**: 解釈器も 1 つになるが、ウィジェットが大きくなり、ブラウザが実際に読む木(`DOMParser`)ではなく別の読み方で確かめることになる。D5 の契約 (a)・(b) を確かめるほうを選んだ。
- **C. 一覧を JSON ファイルにして両方が読む**: TS の型と JSON の二重になる。plugin は TS なので定数を直接 import できる。
- **D. 何でも輪郭・画像にする(ウィジェットは `path` だけ許す)**: 絵文字の色が出ない(Worker に絵文字フォントがない)、SVG が大きくなる。profile ごとに選べるようにした。
- **E. サーバーでだけ検査し、ウィジェットは検査しない**: ウィジェットは `_meta` の SVG を DOM に入れるので、サーバーの不具合で任意の SVG が入る。二重の守りは残し、データで緩められない床(D2)をコードに持つ。
- **F. ウィジェットの検査を今の手書きのまま独立に残し、core のテストでウィジェットの一覧と比べるだけにする**: 床が完全に独立する利点はあるが、#20・#42 と同じく二つの一覧を手で合わせ続けることになる。床だけをコードに固定する D2 で、独立性の大事な部分を残した。

## テストの方針
- core: 適合テスト・共有コーパス・ハッシュ(D5)、`checkSlideSvg` と `checkSvg(deck-serve)` の同じ判定(U4)、変換の各段の単体テスト(偽の `OutlineFont` で。`test/spec-edge.test.ts` の書き方)、`core-purity` に `lib/profiles/` を入れる(import 時の副作用なし)。
- plugin: D5 の 1〜4、`hostOf` → profile の表(U5)。

## 未決の問題
1. U0 の不具合が本番で実際に起きているか(コードからはそう読めるが、再現はしていない)。
2. 絵文字を `<text>` で出せない先が見つかったとき、Worker に絵文字フォントを入れられるか(単色の Noto Emoji でも数 MB。Worker の大きさの上限との兼ね合い)。入れられなければ `forbid`(問題にして、絵文字を外すよう返す)。
3. ChatGPT が古いウィジェットを使っている間に、広げた profile の出力が届く時間差。URI を上げても、会話に残っている古い呼び出しは古いウィジェットで描かれる。拒まれたときの表示(PR #46 の文言)で足りるか。
4. 二つ目の使い手が出たときの profile: ブラウザ・文書への埋め込み(GitHub の Markdown の `<img>` は見る人のフォントで描かれ、幅がずれる)、`png-resvg`、`pptx-picture`。そのとき `fonts`(見込めるフォント)・`limits`(今は plugin の `MAX_SVG_CHARS`)の欄を足すか。

## 範囲外
- PPTX のネイティブの文字と、`svg-shapes.ts` がネイティブにする形の判定(許可リストではなく変換の能力)。
- HTML 形式(`emit-html`)・`markdown-it` / `vitepress` などの埋め込みの profile(未決の問題 4)。
- Copilot のパッケージの作り直しの手順、Copilot 側の CSP の設定。
- ウィジェットの見た目・文言(PR #46 のまま)。
