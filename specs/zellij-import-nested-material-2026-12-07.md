# Nested Material imports — 7 December 2026

Status: implemented locally; hosted qualification pending. Builds on PR #307's
quoted-code preservation and fresh-install dependency correction.

## Retained finding

Baseline `068e59fb` has a single active Material block and calls `trim_start`
on each body line. It flattens nested lists, prints inner `!!!` markers literally
and handles nested code outside the containing callout. The focused regression
fails on that baseline. The pre-fix CLI built from `90b311e7` (identical converter sources through
`068e59fb`) also fails the real MDX assertion:
“Grandchild step” is inside one unordered list instead of the ordered parent and
two nested unordered lists. These failures are retained, not replaced by retries.

## Correction and boundaries

Recursive normalization consumes one four-column body at a time and preserves
remaining indentation. Code spans are reparsed inside each dedented body, so
fenced examples keep literal braces, redirections, attribute lists and Material
markers. Nested `!!!`, `===`, `???` and `???+` blocks become readable Markdown
blockquotes; explicit empty callout titles remain absent. Blank lines separate
sibling blocks. Mixed tabs/spaces follow four-column stops. A 32-container limit
rejects deeper input with its source file and line before the output is written.

The shared emitter reports simplified blocks per source document. This mapping
does not recreate Material icons/theme classes, tab switching/group synchronization,
generated tab anchors or collapse state. Details content remains visible and
searchable. Markers on the same line after a Markdown list/blockquote prefix,
custom plugins and source-generator execution remain outside this increment.
The public conversion reference explains these boundaries and marks the feature
as development after rc.28. No new candidate is published by this change.

Upstream syntax checked against [Material admonitions](https://squidfunk.github.io/mkdocs-material/reference/admonitions/)
and [content tabs](https://squidfunk.github.io/mkdocs-material/reference/content-tabs/).

## Verification

The synthetic fixture runs through the actual CLI, reference/asset rewriting,
MDX compiler and engine search for all six Markdown generator variants. It
checks rendered container ancestry, literal copyable code, nested links and
images, readable details, titleless callouts, sibling boundaries and search.
Normal and dry-run excessive-depth conversions must return exit 2 without
creating a destination. Existing quoted-code and Sphinx coverage remain active.
Unit cases also cover mixed indentation, CRLF/no final newline, unclosed fenced
containers, blank code whitespace and source examples that must not trigger
conversion diagnostics. Hosted source, native installer/image and browser
checks remain required.

## Remaining importer priorities

Inspection of `mkdocs.rs` still finds navigation entries filtered through an
optional parser, the first mapping member selected without validating remaining
members, and configuration inheritance/plugins/snippets without an implemented
resolver or per-plugin inventory. These need a separate preflight and compatibility
increment; this change does not close them. Explicit conversion of indented
Markdown code, interactive Material UI and broader generator plugin mappings
also remain distinct work.

Local structural checks pass: 108 converter tests, 914 workspace tests (five
existing ignored), strict Clippy, real CLI/MDX integration and deep/strict
documentation validation. The final front-matter-aware diagnostic check and
hosted qualification remain pending. The [evidence record](evidence/zellij-import-nested-material-2026-12-07.json)
retains before/after log fingerprints.
