# PR #642 review (Opus, round 1)

Target: feat/deck-rules-figures @ 7463c74c+

## Findings and what was done
- M1 (Major): a "here" slide's map (made by prepareDeck) was compared with the title's count. → Fixed: the count is compared only with a figure the writer wrote (figure / columns / cells); test added.
- m2 (Minor): D7 (b) took a は / が anywhere. → Partly fixed: it must follow a word (Han, katakana, a digit, a letter or a closing bracket), so 「はじめての…」「がん…」 no longer pass. A が that modifies a noun (「売上が大きい上位3社」) is still read as a conclusion: recorded in the code.
- m3 (Minor): nouns in 〜合い. → Fixed: a title ending in 合い is a noun.
- m4 (Minor): 「〜ず」. → Fixed. Imperatives (「守れ」) are left out: rare in titles.
- m5 (Minor): nested brackets. → Fixed: brackets are taken off innermost first.
- n6–n9: left. n8 (改善・悪化・回復・未達・最高・最低・首位 are not in the closed list of D7 (b)) is recorded in the ADR.
