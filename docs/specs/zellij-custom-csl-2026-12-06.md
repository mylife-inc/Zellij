# Native custom CSL styles — 6 December 2026

Status: qualified and merged through [PR #301](https://github.com/mylife-inc/Zellij/pull/301).
Published rc.28 is unchanged. Expanded fonts remain next.

## Behavior

`book.bibliography.style` selects a local CSL file. Optional `style-parent`,
`locale` and `locales` resolve an independent parent and locale data explicitly
under the content root; build never downloads style links. The pinned native
Hayagriva 0.10.1 processor uses the guarded original BibLaTeX entries or original
CSL-JSON fields, preserving editors, translator data and canonical citation keys.
No new runtime executable is required.

The processor runs once in publication reading order. Each occurrence has its
own result and retained item identity after sorting. A bounded inert tree carries
formatting and safe links into HTML, hosted HAST, search and escaped TeX. Note
styles share a global book note sequence with authored footnotes; citations
inside notes stay there. Definitions move after web prose in note order. Styles
without a bibliography omit its page, navigation entry and links. Numeric default
serialization/revision is preserved when no style is selected.

Independent style, dependent style, locale and original catalog bytes contribute
to the revision. The default en-US locale is unchanged upstream data with
attribution and CC-BY-SA-3.0 notice. The processor's bundled style archive is
excluded. Native dependency notices, crate checksums and the locale hash are
recorded under `cli/crates/zellij-docs/assets/csl-*`; exported sites carry them.
No Zellij licensing terms change.

## Boundaries and discovered failures

The processor is not a complete implementation of every CSL extension or data
form. Custom mode supports single typed dates, not ranges, open dates or
literal-only dates. These remain supported by the earlier numeric reader where
documented. User-authored raw TeX/HTML/Typst is never executable. Numeric/author–date
and note styles, sorted clusters, year suffixes, local terms, formatted references,
aligned fields and no-bibliography styles have synthetic acceptance coverage.

Limits: 1–1000 citable entries, 5000 occurrences, 10000 cited items, 64 people per
name field, 16 KiB fields, 8 MiB catalog, 1 MiB per XML input and 16 external locale
files. XML has a 20000-node/64-level limit; macros have cycle, depth and repeated-
expansion budgets, with a combined style/work cap. Output has a weighted 16 MiB
formatting budget. DTD/entity declarations, missing macros, unsafe paths/links
and missing local dependencies fail before replacing the last output.

Dependency defects were reproduced during integration:

- CSL-JSON `raw: 2024-00` panics at citationberg 0.7.0's unchecked month subtraction.
  Empty date-parts and negative month/day boundaries also reach unsafe reader
  assumptions. Input normalization now validates all date fields before invoking
  that reader, including fields not selected by the current style.
- A valid JSON date range reaches Hayagriva's explicit `ranges are not supported`
  panic. Its BibLaTeX importer instead keeps one range endpoint. Custom mode now
  rejects both ranges and open dates explicitly, preserving data and output.
  Date-range support is not patched into or claimed for the upstream libraries.

A later test caught a literal BibTeX date bypassing a typed-date-only guard;
custom mode now rejects unrepresentable literal dates as well. These failures
are retained in local qualification logs, not hidden by the final passing cases.

The first compiled author–date PDF exposed a renderer defect: a TeX control
word consumed the whitespace-only leaf between a locator label and its number
(`pp.42–44`). The renderer now explicitly terminates that control word. The
original extracted-text assertion remains unchanged and guards the actual PDF.
Source run `47733273496` on `35a6d63` reproduced it in the container PDF suite.

The first 1,000-entry/5,000-occurrence stress run completed, but inspecting its
results found only 256 unique year suffixes. Hayagriva stores the suffix index in
`u8`, wrapping entry 257 back to `a`. A recorded local patch retains `usize`
through index assignment and letter conversion. The new regression checks all
1,000 distinct outputs, boundary suffixes and repeated occurrences for both
BibTeX and CSL-JSON. Original package hashes, notices, test data and the small
patch scope are retained under `cli/vendor/hayagriva`; the large bundled style
archive remains disabled in the distributed CLI. Date guards remain separate.

A locale regression also reproduced silent English labels when accepted language
tags differed only in casing. Codes are now canonicalized before processor lookup.
Regional locales use the processor's primary-dialect fallback; embedded and
external bare-language files are handled explicitly. A failing-before/passing-
after regression checks mixed casing, French Canadian fallback and local versus
embedded terms. No remote locale download or fallback on a missing requested
language is introduced.

## Verification

- Fifteen focused native tests cover all adapters, occurrence identity, note
  order, disambiguation, local dependencies/revisions, path/graph guards,
  unsupported dates and original-output preservation.
- The full workspace passes after a retained first-run timeout in the existing
  Cloudflare loopback large-upload test. That exact test passes separately with
  its original five-second deadline; the subsequent full run passes. No timeout,
  retry or provider behavior changes. The original cause is unproven.
- Strict workspace Clippy, all 567 engine tests and workspace typechecks pass.
- Portable and rich relocated file sites pass in Chromium/WebKit with scripts
  on/off and blocked HTTP requests. Synthetic author–date, note and numeric
  styles check actual formatting, keyboard links and narrow layouts.
- Cached LuaHBTeX produces author–date, note and numeric PDFs with an empty PATH.
  Extracted text, embedded/subset/Unicode fonts and visual checks pass locally
  after the spacing fix. Local qpdf is absent; hosted PDF qualification retains
  mandatory qpdf checks. The upstream Art History style also builds successfully
  against the synthetic manuscript.
- The books reference and Quickstart explain local style selection, dependencies,
  locators, notes and limitations, explicitly as development after rc.28.

## Hosted qualification and merge

Source `a62683504175e0439e16976283f67720e90250e2` passes all 38 executable
jobs in [CI 47736665347](https://github.com/mylife-inc/Zellij/actions/runs/47736665347)
(one conditional skip), all nine jobs in
[cached-PDF 47736665373](https://github.com/mylife-inc/Zellij/actions/runs/47736665373),
and documentation workflow `47736665344` with production publication skipped.
The Rust workspace reports 891 passes and five existing ignored tests; separate
upstream BibLaTeX and Hayagriva suites pass 61 and 57 tests respectively.
All six native CLI packages, installer lifecycles and cached-PDF platforms pass.

The source browser report retains one flaky WebKit focus-test outcome: two failed
attempts followed by a pass, alongside 561 expected results, 179 conditional
skips, no unexpected final outcomes and no runner errors. This is not a clean
first-attempt report. The separate [frame-pause fixture follow-up](zellij-browser-frame-pause-2026-12-07.md)
retains the traces and a controlled reproduction; it changes test scheduling,
not citation or navigation product behavior.

The actual optimized Mac Intel archive is 11,259,336 bytes (1,064,509 more than
the earlier BibTeX-only qualification archive; 1,126,082 more than published
rc.28). Its executable is 22,576,384 bytes. Artifact ZIP and release-archive
checksums are verified before execution. With an empty PATH, it builds all three
style fixtures, preserves the old site after invalid-date input, resolves the
French regional locale, and verifies 1,000 distinct suffixes across 5,000
occurrences. The processor's bundled style archive remains disabled.

PR #301 merges as `878ec15ed528337355c2528a798d27d332d468d0`, tree
`392b773c90a8b4f325649c56c86e4fec87bc4621`, exactly matching the qualified source.
Only the identical merge skips duplicate CI. The
[machine-readable record](evidence/zellij-custom-csl-2026-12-07.json) retains
prior failed/superseded heads, native package sizes/hashes, PDF sample hashes,
source jobs and browser retry evidence. This is not a new candidate release.

## Subsequent font-fidelity finding

The expanded-font investigation later finds substitution warnings in all three
original accepted citation PDFs. Their readable text and embedded-font checks
did not establish preservation of small capitals. The separate
[font-shape correction](zellij-pdf-font-shapes-2026-12-07.md) records that gap,
selects the already included compatible Libertinus family for the synthetic
styles, and rejects individual/summary substitution warnings before publishing.
It also retains light-weight requests in TeX. The original qualification and
artifacts above remain evidence of what was tested at that source; they are not
rewritten as having caught these later findings.
