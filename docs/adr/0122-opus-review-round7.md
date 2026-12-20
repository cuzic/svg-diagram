# ADR 0122 review (Opus, round 7)

Target: docs/adr-claude-slides-export @ af3b9318

Method: I checked each round-6 finding against the revised D2 and D3. I read the new svg grouping rule against the paint order seen in the round-6 dumps (`chart-combo`, `chart-bubble`, `chart-kde2d`). I checked where annotation lines are written (`connectXml` in `lib/pptx/slide-core.ts`, `annot` in `lib/types/containers.ts`). I compared the new section "オーナーの決定" with D2, D4, D6, D7 and 段階.

Owner decisions are taken as given and are not findings: lines are editable `<x-connector>`s and glue loss comes with that, text under 24px only warns, output stops at files, and there is one under-24px warning per figure. The question under 未決 and the counts S1 is set to measure are not findings.

## Previous round

| Round 6 | Status | Note |
|---|---|---|
| M1 svg lines: grouping and paint order not stated | resolved | D2 now says: svg-bound lines and shapes of the same band that are consecutive in paint order make one `<svg>`, placed at the first one. Any other part painted between them starts a new svg. `aria-label` is the band name. This keeps paint order: gridlines stay under the bars and the series line stays over the bars and under its markers. It is simpler than the overlap rule I proposed. In charts it gives about one svg per line, because each tick is followed by its label (`chart-combo` 15 lines / 15 runs). That changes how many parts there are, not whether the slide is right. S1 criterion 2 now counts svgs per band, and 未決 1 asks the owner about chart series. So the count is not a finding. |
| n1 custGeom line definition takes closed unfilled outlines | resolved | D2 now reads "塗りがなく輪郭が開いているもの。塗りのない閉じた輪郭は D3 の図形", which matches D3 and the background. "輪郭が開いている" is still in the `<x-connector>` test. It is now always true there, so it does no harm. |

## Conclusion

Both round-6 findings are fixed. The grouping rule keeps paint order and can be built as written for band lines. The section "オーナーの決定" matches D2 (glue loss), D6 (files only, no network) and 段階 (MCP after S2). One gap remains, and it is small. The rule and its `aria-label` are written for band lines only, and annotation lines have no band. There is also one wording point in D4.

## Findings

### m1 (Minor): the svg grouping rule and its `aria-label` do not cover annotation lines
- Evidence:
  - D2 sends annotation lines (`annot` bracket and callout) to svg. Then it groups "描く順で続いている同じ帯のもの" and sets "`aria-label` は帯の名前".
  - Annotation lines are connects, not band parts. `connectXml` writes them after all bands, in `ld.connects` order. Plain connects (which become `<x-connector>`s) come between them, and all connect labels come after all connect lines. So two annotation lines can be next to each other in paint order, but they have no band. The ADR does not say whether they share one svg, and it gives them no `aria-label`, which the type needs for every `<svg>`.
- Fix: Add one sentence to D2: "注釈の線は 1 本ずつ 1 つの `<svg>` にし、`aria-label` は注釈の文字(なければ bracket / callout の種類)にする".

### n1 (nit): D4 still says "警告の数", which predates owner decision 2
D4 ends with "書き出しの結果に、警告の数と、最小の字の大きさ(倍率を掛けたあと)を返す". Owner decision 2 says there is one warning per figure, with the smallest size and the number of small texts. Decision 2 also says that D4 and D7 follow it. A reader of D4 alone may still build one warning per text run. Write it in D4 as "図ごとに 1 つの警告(24px 未満の字の件数と、一番小さい字の大きさ)". In a deck, also say whether "図" means one slide or the whole deck. Per slide fits the rest of D4, because the deck text (title, lead, notes, sources) is scaled per slide.

## Verdict
converged: yes (Blocker 0 / Major 0 / Minor 1 / nit 1)
