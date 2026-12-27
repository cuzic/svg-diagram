# ADR 0139 のレビュー(Opus、4 回目)

対象: docs/adr/0139-edge-mono-font.md(0f69266d。基点 `origin/main` b3bd0aea)。3 回目の直し(M1 の `covers` の例を `Ą` U+0104 に、
基点を b3bd0aea に、`realEngine` を使う試しを 35 ファイルに、8〜72px の 1px 違う大きさの一覧、背景の `export_deck_pptx`)は
まだ見られていなかった。それを確かめ、そのうえで ADR 全体(D1〜D8、決めてほしいこと 1〜9、確かめ方、2 つのリポジトリの順番)を
照らした。MCP は `cuzic/svg-diagram-mcp-plugin` の `origin/main` 520ff3f を fetch して `git show` で読んだ(手元の作業ツリーは古い枝)。

## 走らせたこと

- フォント: 上流の `liberation-fonts-ttf-2.1.5.tar.gz`(sha256 `7191c669…`。中の Mono Regular `f2b83c76…`・Bold `bd62a067…`)と、
  CI が固定する Noto Sans JP(Regular `dff723ba…`・Bold `1b0edfb5…`。MCP の `origin/main` の `fonts/` も同じバイト列)。
- harfbuzzjs 1.6.3(このリポジトリの `node_modules`)の `collectUnicodes`、と fontconfig の `fc-query` の charset の 2 つで字の有無を見た。
  - U+0104 `Ą`: Liberation Mono の Regular・Bold に有り、Noto Sans JP の Regular・Bold に無い(2 つの道具で同じ)。U+010C `Č` も同じ。
  - U+2212: 両方に有る(3 回目の M1 のとおり)。
  - Liberation Mono に有り Noto Sans JP に無い字は、Regular・Bold とも 1,708 字で、最初は U+0104。Liberation Mono は 2,305 字。
- 高さの丸め(8〜72px、和を 1 度丸める形と ascent・descent を別に丸める形の違い):
  - Liberation Mono(upem 2048、1705/−615。Regular・Bold 同じ): 21・25・26・27・28・32・34・51・55・56・57・58・62・64px の 14。ADR の一覧と同じ。
  - Noto Sans JP(upem 1000、1160/−288。Regular・Bold 同じ): 8・10・15・16・19・23・26・28・30・41・46・47・53・54・57・61・64・68・71・72px の 20。
    ADR の「8・10・15・16・19・23・26・28・30・41px など 20」と同じ。
- 上流の TTF と Debian の `fonts-liberation`(Regular `d18235f1…`)の 2,305 字の字形と輪郭を harfbuzzjs で比べた: 違いは 0。CI の
  Node の側(fontconfig の Debian のファイル)と edge の側(上流のファイル)で画素を比べても、フォントのバイト列の違いは出ない。
- `grep -rl realEngine test`: `test/helpers` の外で 35 ファイル。`test/spec-edge.test.ts:246` の除き方は今も型(`type !== 'terminal'`)。
- harfbuzzjs の型(`index.d.mts`): `Feature.fromString` と `shape(font, buffer, features?: Feature[])` があり、D4 の小さな interface で足りる。
  `lib/font-metrics.ts:101-103` の `monoFeatures` が同じ並びを今持つ(D4 で `text-engine-hb.ts` に移すもの)。
- MCP 520ff3f: `textEngine()` を使うのは `src/tools.ts`(`render_diagram`)・`src/deck.ts`(`render_deck`・`export_deck_pptx`)・
  `src/pptx.ts`(`export_pptx`)で、背景の 4 つの道具と合う。`wrangler.jsonc` の `rules` は `**/*.otf`・`**/*.html` だけ、
  `src/modules.d.ts` の `shape` は引数 2 つで `Feature` が無い(D5 が足すもの)。README の 7 行目・47 行目、`fonts/LICENSE`、
  `test/worker.test.ts` は D5 の書いたとおり。開いている PR は #44・#40 で、D5 とぶつからない。

## 3 回目の直しが合っているか

| 指摘 | 判定 | 見たこと |
| --- | --- | --- |
| M1 `covers` の例を U+0104 に | 直った | U+0104 は Liberation Mono 2.1.5 に有り、固定した Noto Sans JP に無い(2 つの道具で)。確かめ方の試しは書いたとおりに通る |
| m1 基点 b3bd0aea・D8 (0) は済み | 直った | |
| m2 35 ファイル | 直った | |
| m3 8〜72px の一覧 | 直った | 等幅 14・sans 20 の大きさとも測り直した値と同じ |
| n1 `export_deck_pptx` | 直った | MCP の `src/deck.ts` が `renderDeckPptxEdge` を `textEngine()` で呼ぶ |

## ADR 全体の照らし合わせ

| 決めてほしいこと | D | 確かめ方 | 順番(D8) | 判定 |
| --- | --- | --- | --- | --- |
| 1 Liberation Mono | D1 | `text-engine-hb.test.ts` の 117.6px | (1) | 合う |
| 2 上流から sha256 で | D1・D6 | CI の取り方 | (1)・(3) | URL と sha256 を付ける先が無かった(m1) |
| 3 間引かない | D2 | | (3) | 合う |
| 4 Bold も | D1・D5 | 表の bold の等幅 | (3) | 合う |
| 5 入れ直しは #699・#698 の後 | D5 | | (2) | 合う(#699 は開いた PR、#698 は開いた Issue) |
| 6 エンジンは core に | D4 | 決まりの試し・`package.test.ts` | (1) | 合う |
| 7 sans の丸めはそろえない | D3 | 21px の高さ | (1) | `textBox` の丸めの試しが無かった(m2) |
| 8 ギャラリーを作り直す | D5 | | (3) | 合う |
| 9 デプロイは確認の後 | D8 (4) | | (4) | 合う |

順番は、(1) このリポジトリ(D4 のエンジン・D6 の CI と試し・D7 の ADR 0137 の直し)→(2) core の入れ直し →(3) MCP の PR、で
(3) は (1)・(2) が無いと作れない(MCP の 2 つのエンジンが `harfbuzzTextEngine` を import する)。前後の食い違いは無い。

## 指摘

| # | 重さ | 指摘 | 根拠 | 直し |
| --- | --- | --- | --- | --- |
| m1 | Minor | D1・決めてほしいこと 2 の「上流から取り sha256 で固定」に、取る所の URL と、sha256 を tar.gz と中の TTF のどちらに付けるかが無い(2 回目の m1 の後半が残っていた)。上流の 2.1.5 はリリースの添付が無く、tar.gz はリリースの本文のリンクだけなので、実装者が探すことになる | `gh release view 2.1.5 -R liberationfonts/liberation-fonts`(assets 0、本文に `files/7261482/…`) | D1 に URL・tar.gz の sha256・中の 2 つの TTF の sha256 と、CI は tar.gz、MCP の README は TTF を書くこと、Debian のファイルと輪郭が同じことを足した |
| m2 | Minor | D3 は等幅の `measure` の `h` と `textBox` の `ascent`・`descent` の両方を丸めると決めたが、確かめ方は 21px の `h` だけ。`textBox` を丸め忘れても試しは通る(確かめ方の最初の項の「Node の `textBox` と同じ高さ」は大きさを決めておらず、14px などでは違いが出ない) | 上の 8〜72px の測り(14px は一覧に無い) | 確かめ方の高さの項を「21px で `h` と `textBox` の `ascent`・`descent`」にした |
| n1 | Nit | 確かめたことの `--dry-run` の大きさは Debian のファイルで測ったもの。上流のファイルは 2 つで 0.18 KiB 小さいだけで、+613 KiB・0.9%・22% は変わらない | 319,508 + 307,996 B と 319,624 + 308,068 B | 直しは要らない |
| n2 | Nit | 確かめ方の `test/pure-entries.test.ts` は例の図の決定性の試しで、新しいモジュールとの関わりは薄い(2 回目の m2 に書いたとおり) | | 害は無いので残す |
| n3 | Nit | MCP の harfbuzzjs は 1.6.4、このリポジトリは 1.6.3。D4 が使う形(`Feature.fromString`・`shape` の 3 つ目の引数)は 1.6.3 の型にある。1.6.4 は手元に入れて確かめていない | MCP `package.json`、このリポジトリの `node_modules/harfbuzzjs` | 直しは要らない(MCP の PR の型の検査で分かる) |

Blocker 0・Major 0・Minor 2・Nit 3。

## 推奨の変更

無い。9 つの「決めてほしいこと」の推奨はそのまま。m1 は決めてほしいこと 2 の推奨を具体にしただけで、変えていない。
