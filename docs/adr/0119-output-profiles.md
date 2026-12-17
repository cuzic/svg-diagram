# ADR 0119: 出力先ごとの能力の定義(output profile)— 出す側と受ける側の許可リストを 1 つのデータから作る

- 状態: 提案(設計のみ。実装は U1 から)
- 日付: 2026-12-17
- 基点: `main`(f64e729c)
- 関連: ADR 0007(ports。フォントは外から渡す)、ADR 0031(中核に I/O を置かない)、ADR 0045(ブラウザ入口。絵文字の幅 `EMOJI_EM`)、ADR 0056(デッキの配信。`lib/present/svg-allow.ts` の許可リスト D3)、ADR 0027・0054・0055(PPTX)、ADR 0100(resvg で PNG)、ADR 0103・0105・0118(輪郭にした文字)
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
- `appearance: 'auto'`: 67 種すべてに `<style>`(明暗の `@media`)が出て、2 では捨てられる。サーバーがこの指定を通すか、どこかで外しているかは U1 で確かめる(同じ種類のずれが、まだ見つかっていないだけかもしれない)。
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
/** 属性の値の規則。正規表現は文字列で持ち、使う側が new RegExp(`^(?:${src})$`, 'u') で読む(フラグも含めて決め打ち)。 */
type ValueRule =
  | {kind: 'number'}                       // 符号・小数を含む数 1 つ
  | {kind: 'length'}                       // 数か「数px」
  | {kind: 'enum'; values: readonly string[]}
  | {kind: 'paint'}                        // none・currentColor・色名・#hex・rgb(a)()・url(#id)
  | {kind: 'fragment'}                     // #id だけ
  | {kind: 'pattern'; source: string}      // 上で書けないもの(font-family の ^[\w ,'"-]+$ など)
  | {kind: 'free-text'};                   // aria-label など、人が読む語。url( を見ない

interface ElementRule {
  attrs: Readonly<Record<string, ValueRule>>;   // この要素だけに許す属性
  parents?: readonly string[];                  // 置ける親(なし = どこでも)
  content: 'elements' | 'text' | 'empty' | 'css';
}

type ProfileId = 'browser' | 'deck-serve' | 'mcp-widget' | 'm365-copilot' | 'pptx-picture' | 'png-resvg';

interface OutputProfile {
  id: ProfileId;
  /** データを変えたら 1 増やす。plugin はこれでウィジェットの URI を上げる(D5)。 */
  revision: number;
  /** verified: 実物で確かめた。unverified: 推定。aliasOf があれば、そのデータをそのまま使う。 */
  status: 'verified' | 'unverified';
  aliasOf?: ProfileId;
  /** unverified のとき、verified にするまでに確かめること(D7)。 */
  checklist?: readonly string[];
  svg: {
    elements: Readonly<Record<string, ElementRule>>;
    globalAttrs: Readonly<Record<string, ValueRule>>;  // どの許可した要素にも付けてよい属性
    attrPatterns: readonly string[];                    // data-* など、名前の規則(文字列の正規表現)
    css: 'none' | 'media-only';                         // <style> と style="" を許すか
    images: 'none' | 'data-png-jpeg';
  };
  /** 出力時の変換の方針(D3)。 */
  text: 'live' | 'outline' | 'native';
  emoji: 'live-text' | 'color-glyph' | 'outline-mono' | 'forbid';
  /** live の文字・絵文字を描くと見込めるフォント(font-family の値の候補)。outline のときは測るフォント。 */
  fonts: readonly string[];
  limits?: {maxChars?: number};
}
export const PROFILES: Readonly<Record<ProfileId, OutputProfile>>;
```

- 名前は**受ける側の部品**で付ける(`mcp-widget`)。ChatGPT と Claude は同じウィジェットを表示するので、別の profile にしない。ホストの名前は D6 で profile に対応させる。
- `m365-copilot` は `aliasOf: 'mcp-widget'`、`status: 'unverified'` で始める(D7)。
- `deck-serve` は ADR 0056 の `svg-allow.ts` の中身をこの形に移したもの(U5)。`browser` は core が出すもの全部(制約の検査をしない profile。変換もしない)。

### D2: 検査器は 1 つの解釈器で、データだけを profile ごとに変える
`checkSvg(svg, profile): SvgCheck` を `lib/profiles/check.ts` に置く。ADR 0056 の `checkSlideSvg` の厳しいトークナイザ(コメント・CDATA・DOCTYPE・実体参照・`on*`・`href` の検査)をそのまま使い、要素・属性・値・親・中身の判定だけを profile のデータで行う。`checkSlideSvg(svg)` は `checkSvg(svg, PROFILES['deck-serve'])` の別名として残す。

違反は `{where, what, rule: 'profile/<id>'}` で返す。`where` は ADR 0056 と同じ要素の道筋とオフセット。

### D3: 範囲外の表現は、出力時に変換する。変換できないものは問題にする
`applyProfile(svg, profile, ports): {svg, problems, notes}` を `lib/profiles/apply.ts` に置き、描画の**最後の段**で呼ぶ(`renderSpecEdge`、`pptx/edge` の絵、`present` のスライド、CLI の `build --profile`)。順序は固定。

| 段 | 条件 | 変換 | 既存の部品 |
|---|---|---|---|
| 1 明暗 | `css: 'none'` で `appearance: 'auto'` の `<style>` がある | 明るい側だけにする(`notes` に 1 行) | `lightSideOf`(`lib/appearance-auto.ts`、spec/edge で公開済み) |
| 2 文字 | `text: 'outline'` | `<text>` をグリフの輪郭にする | `outlineText`(`lib/svg-outline.ts`)。フォントは port(`OutlineFont`) |
| 3 絵文字 | `emoji: 'live-text'` | 絵文字だけ `<text font-family="…emoji…">` で残す | `outlineText({liveEmoji: true})`。幅は `EMOJI_EM`(ADR 0045) |
| | `emoji: 'color-glyph'` | COLR の層を `<path>`、ビットマップを `<image>` にする | `lib/emoji-color.ts`(いまは Node の HarfBuzz に結び付いている。port に分ける) |
| | `emoji: 'outline-mono'` | 単色の絵文字フォントの輪郭にする | `outlineText` に絵文字フォントの `OutlineFont` を足すだけ |
| | `emoji: 'forbid'` | しない | 問題 `profile/emoji`(どの語のどの絵文字か) |
| 4 検査 | 常に | しない | `checkSvg(svg, profile)`。外れたら問題 `profile/<id>` |

- 段 4 で外れたら、**サーバーは図を返さずに問題として返す**(`isError`、どの要素・属性か)。ウィジェットの捨てる処理(D4)は二重の守りとして残るが、サーバーが通したものをウィジェットが捨てることは起きない(D5 のテストで保つ)。
- 変換は**profile が許していない表現だけ**に当てる。許されている表現(例えば `mcp-widget` の絵文字の `<text>`)は変えない。
- 文字の欠け(フォントにない字)は今までどおり `missingIssues` の問題(輪郭の段の結果)。
- PPTX のネイティブの文字(`text: 'native'`)は `lib/pptx/` が DrawingML で書くもので、SVG の許可リストの対象外。`pptx-picture` は PPTX に入れる**絵**の SVG と、その PNG の予備(resvg)の profile である。

### D4: ウィジェットは profile のデータを、サーバーから注入されて読む(単一の情報源)
ウィジェットの `ALLOWED` / `ATTRIBUTES` / `PAINT` などの**手書きの一覧を消す**。代わりに次のようにする。

1. `widget.html` に `<script type="application/json" id="profile">__SVG_DIAGRAM_PROFILE__</script>` を置く。
2. Worker は `resources/read` でウィジェットを返すとき、同梱した core の `PROFILES['mcp-widget']` を JSON にして置き換える(`WIDGET_HTML` はすでに文字列として import しているので、ビルドの段を足さずに済む。置き換えは isolate ごとに 1 回)。JSON は `<` を `<` にして埋める。
3. ウィジェットの `parseSafe` は、そのデータを読む**汎用の解釈器**(要素・属性・値の規則・親・中身)になる。読み方は `DOMParser` のままにする(実際に描くブラウザの読み方で確かめるのが二重の守りの意味)。

ビルド時に `widget.html` を生成する案(B1)、core の検査器をウィジェットに束ねる案(B2)は「検討した案」を参照。

### D5: ずれたらテストが落ちる(core・plugin の両方)
- **core の適合テスト**(`test/profiles-conformance.test.ts`): カタログの全部品の例を、`appearance: 'light'` と `'auto'`、ラベルに絵文字を足したもの、の 3 通りで描き、変換の対象のどの profile でも `applyProfile` のあと `checkSvg` が通ること。core に新しい要素・属性を出すコードが入ると、ここで落ちる。直し方は (a) profile に足して `revision` を上げる、(b) D3 の変換を足す、のどちらか。`test/spec-edge.test.ts` の `WIDGET_ELEMENTS` は消す。
- **core の共有コーパス**: `svg-diagram/profiles/fixtures` に、profile ごとの「通すべき SVG」「拒むべき SVG」(PR #46 のテストの悪意のある例: `<text onclick>`、`font-family` の `url(`、`title` の中の `<text>` など)を置く。core の `checkSvg` はこれで試す。
- **plugin のテスト**:
  1. 注入した JSON が `PROFILES['mcp-widget']` と deep-equal であること(注入の取りこぼし)。
  2. ウィジェットに手書きの許可リストが残っていないこと(`widget.html` に要素名の一覧の `new Set([` がない)。
  3. 実ブラウザ(`test/widget-browser.test.ts`)で、共有コーパスの全件についてウィジェットの判定が `checkSvg` と同じであること。二つの解釈器のずれはここで見つかる。
  4. ギャラリーの全図 × 絵文字(PR #46 のテスト)がウィジェットで表示されること(今のテストを残す)。
- **改訂と URI**: ChatGPT は URI が変わるまで古いウィジェットを使い続ける(PR #46 で `widget-v6.html` に上げた理由)。plugin は `PROFILES['mcp-widget'].revision` を `widget-profile.lock` に書いておき、同梱した core の `revision` と違えばテストが落ちる。直すときはウィジェットの URI を上げて lock を更新する。古い URI(Copilot のパッケージに固定したもの)も最新のウィジェットを返す、という今の決まりは変えない。

### D6: 呼び出し側は出力先の名前だけを渡す。既定はホストから決める
- ツールの引数に `target?: 'mcp-widget' | 'm365-copilot' | 'svg-file'`(`svg-file` = `include_svg` で SVG を添付するとき。`browser` の profile)を足す(U4)。profile の中身は引数にしない。
- 引数がなければ、plugin がすでにログに出している `hostOf(headers)`(`src/log.ts`)で決める。

| host | 決め方 | 既定の profile |
|---|---|---|
| `copilot` | `x-microsoft-ai-conversationid` ヘッダ | `m365-copilot`(いまは `mcp-widget` の別名) |
| `chatgpt` | User-Agent に openai / chatgpt | `mcp-widget` |
| `claude` | User-Agent に anthropic / claude | `mcp-widget` |
| `browser` / `other` | それ以外 | `mcp-widget`(知っている中で一番狭いもの) |

- ホストの判定はヘッダの推定で、偽れる。**profile の選択は見た目の再現の度合いを決めるだけで、安全を決めない**(安全を決めるのはウィジェットの検査)。だから推定で足りる。
- Copilot はツールの定義を固定するので `target` を渡さない。Copilot の既定はヘッダで決まり、パッケージを作り直さずに profile を変えられる。
- ログの 1 行に `profile=<id>@<revision>` を足す(`host=` の隣)。

### D7: 「未確認」を状態として持つ
`status: 'unverified'` の profile は次のように扱う。

- データは `aliasOf` の先を使う(いまは `mcp-widget`)。
- 適合テストは別名の先と同じに通す。加えて `checklist` が空でないことをテストで求める。
- `verified` にする PR は、チェックリストの各項目の結果(どのクライアント・いつ・何を見たか。スクリーンショットは架空のデータの図で)を ADR の追記か `docs/` に残す。

`m365-copilot` のチェックリスト(初版):
1. ツールの呼び出しが届き、`host=copilot` のログが出る(関数 0 個・トークン取得の失敗が解けていること)
2. 返答がウィジェットで表示されるか、画像・Adaptive Card・文字のどれで出るか
3. ウィジェットで表示されるなら、絵文字の `<text>` がそのまま描かれるか(`mcp-widget` の前提が成り立つか)
4. ウィジェットの iframe の CSP(`data:` の画像、`<style>`)と、返せる SVG の大きさの上限
5. 応答時間の上限(サーバーの `cpu_ms` とは別に、Copilot が待つ時間)

2 の結果が「画像」なら `m365-copilot` は別名をやめ、`text: 'outline'`・`emoji: 'color-glyph'` か `'outline-mono'` の独自の profile にする(絵文字のフォントが Worker に要る。未決の問題 2)。

## 段階(各段で出荷できる。小さいものから)

| 段 | どこ | 内容 | 出荷したときに変わること |
|---|---|---|---|
| U1 | core | `lib/profiles/`: 型・`PROFILES`(`mcp-widget` は PR #46 を入れたウィジェットと同じ中身、`m365-copilot` は別名)・`checkSvg`・共有コーパス。`svg-diagram/profiles` を公開。適合テスト(この段では変換なしで、`mcp-widget` について `light` と絵文字の 2 通り)。`WIDGET_ELEMENTS` を消す。`auto` の `<style>` がサーバーに届くかを確かめて結果を書く | core が widget に合わない出力を足すと core のテストで落ちる |
| U2 | plugin | core を同梱し直し、ウィジェットに profile を注入(D4)、手書きの一覧を消す、D5 の plugin のテスト 1〜3 と lock | 許可リストの情報源が 1 つになる |
| U3 | core | `applyProfile`(段 1・2・3 の `live-text`・`forbid`・4)。`renderSpecEdge(spec, engine, {profile})`、`pptx/edge` の絵。適合テストに `auto` を足す | サーバーが合わない図を問題として返す(ウィジェットが黙って捨てない) |
| U4 | plugin | `target` 引数(ChatGPT・Claude の `tools/list`)、`hostOf` からの既定、ログの `profile=` | 出力先ごとに違う変換ができる |
| U5 | core | `svg-allow.ts` を `deck-serve` の profile に移す(同じ判定をテストで確かめる)。`png-resvg`・`pptx-picture` のデータ。CLI `svg-diagram lint --profile <id>` | 許可リストの 3 つの写しがなくなる |
| U6 | 両方 | `m365-copilot` のチェックリストを実物で確かめ、結果で別名をやめるか決める | Copilot の扱いが推定でなくなる |
| U7 | core | 必要になったら `color-glyph` / `outline-mono` を Worker で(`emoji-color.ts` を port に分ける) | 絵文字を `<text>` で出せない先にも絵文字を出せる |

U1 と U2 だけで #20・#42 の種類のずれは起きなくなる。U3 以降は、合わない先に何を出すかの話である。

## 検討した案

- **A. ウィジェットの許可リストを広げる(PR #46 のやり方を続ける)**: その場の修正としては正しく、U1 の `mcp-widget` のデータはそれを写す。ただ、次に core が足すものでまた同じことが起きる。
- **B1. plugin のビルドで `widget.html` を生成する**: 静的なファイルを作る段が要り、生成物をコミットするかどうか、`wrangler dev` との順序が増える。D4 は import 済みの文字列を置き換えるだけで、同じことができる。
- **B2. core の `checkSvg` をウィジェットに束ねる**: 解釈器も 1 つになるが、ウィジェットが大きくなり、ブラウザが実際に読む木(`DOMParser`)ではなく別の読み方で確かめることになる。D5 の 3 で、二つの解釈器が同じ判定をすることを確かめるほうを選んだ。
- **C. 一覧を JSON ファイルにして両方が読む**: TS の定数から型が付かず、型と JSON の二重になる。plugin は TS なので定数を直接 import できる。JSON が要る使い手が出たら、定数から書き出す(範囲外)。
- **D. 何でも輪郭・画像にする(ウィジェットは `path` だけ許す)**: 絵文字の色が出ない(Worker に絵文字フォントがない)、SVG が大きくなる、文字が選べなくなる。profile ごとに選べるようにした。
- **E. サーバーでだけ検査し、ウィジェットは検査しない**: ウィジェットは `_meta` の SVG をそのまま DOM に入れるので、サーバーの不具合や途中の改ざんで任意の SVG が入る。二重の守りは残す。

## テストの方針
- core: 適合テスト(D5)、共有コーパス、`checkSlideSvg` と `checkSvg(deck-serve)` が既存の `present-svg-allow` テストで同じ判定(U5)、`applyProfile` の各段の単体テスト(偽の `OutlineFont` で。`test/spec-edge.test.ts` の書き方)、`core-purity` に `lib/profiles/` を入れる(import 時の副作用なし)。
- plugin: D5 の 1〜4、`hostOf` → profile の表のテスト、lock と URI のテスト。

## 未決の問題
1. `appearance: 'auto'` の図が、いまサーバーからウィジェットに届いているか(届いていれば #42 と同じ種類の未報告の不具合。U1 で確かめる)。
2. 絵文字を `<text>` で出せない先が見つかったとき、Worker に絵文字フォントを入れられるか(単色の Noto Emoji でも数 MB。Worker の大きさの上限との兼ね合い)。入れられなければ `forbid`(問題にして、絵文字を外すよう返す)。
3. ChatGPT が古いウィジェットを使っている間に、新しい profile の出力が届く時間差。URI を上げても、会話に残っている古い呼び出しは古いウィジェットで描かれる。拒まれたときの表示(PR #46 の文言)で足りるか。
4. `fonts` を live の文字にどこまで使うか(`browser` で、見る人が持っていると見込めるフォントの一覧を持つか)。GitHub の Markdown(`<img>` で埋める SVG。見る人のフォントで描かれ、幅がずれる)を `markdown-img` の profile にするか。
5. `limits` に何を入れるか(いまは `MAX_SVG_CHARS` が plugin にある)。

## 範囲外
- PPTX のネイティブの文字と、`svg-shapes.ts` がネイティブにする形の判定(許可リストではなく変換の能力)。
- HTML 形式(`emit-html`)・`markdown-it` / `vitepress` などの埋め込みの profile(未決の問題 4 で決める)。
- Copilot のパッケージの作り直しの手順、Copilot 側の CSP の設定。
- ウィジェットの見た目・文言(PR #46 のまま)。
