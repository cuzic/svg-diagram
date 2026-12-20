# PR #643 review (Opus, round 1)

Target: feat/deck-rules-text

## Findings and what was done
- M1 (Major): specTexts read only a list of field names, missing many parts' text (a table's array rows, fmea, why trees, compare's rows / cols …). → Fixed: every string is read but the fields of ids, references and enum values; tests added.
- M2 (Major): a slide holding both spellings skipped the deck's check altogether. → Fixed: a variant is left out only when all its spellings are on one slide.
- m3 (Minor): column / cell text, a callout's label and a question slide's answer were not in D30's text. → Fixed.
- m4 (Minor): sentenceCount keeps one depth for all brackets; an unclosed 「（」 makes the rest one sentence. → Left (rare).
- m5, m6 (Minor): English variants: termVariants keeps one spelling per case class, so the message may name part of them; ALLCAPS headings are a variant. → Left; recorded in the ADR.
- nits: left.
