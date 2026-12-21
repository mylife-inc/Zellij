# Native BibTeX bibliography input — 6 December 2026

Status: qualified and merged through [PR #298](https://github.com/mylife-inc/Zellij/pull/298).
Published v0.2.0-rc.28 does not include this change. This is the first integrated piece of
the required [citation/font phase](zellij-citation-font-plan-2026-12-06.md), not
completion of custom CSL styles or broader fonts.

## Behavior and implementation

A book can set `book.bibliography.source: references.bib` and keep its existing
`[@key]` markers, clusters and locators. The native parser feeds the existing
numeric registry once; portable HTML, hosted document trees, search and PDF TeX
use the same text, numbers, links and reading order. CSL-JSON remains supported
with unchanged output. Original catalog bytes still contribute to content
revision, including unused metadata; watch snapshots include `.bib` edits.

`biblatex` 0.12.0 is pinned without additional tools or an online citation
service. New transitive packages are paste, strum/strum_macros, unscanny and
roman-numerals-rs. Parser notices are embedded in the CLI and exported with `.bib`
books (`_zellij/bibtex-notices.txt`, or hosted `assets/bibtex-notices.txt`). Native
archive layout stays one executable. The parser and relevant new dependencies
use their MIT option; roman-numerals-rs uses its 0BSD option. This does not change
Zellij's own license or the separately approved PDF-adapter scope.

The wrapper expands case-insensitive string macros with concatenation and month
abbreviations before invoking resolved parsing. It validates crossref/xdata
parents, cycles, depth and repeated traversal work, including acyclic diamond
expansion. It bounds field/cumulative expansion and inherited metadata work,
rather than only checking raw input size. URL/DOI and cross-reference hyphens
are protected from the parser's typographic dash conversion. Common URL escapes
are normalized without allowing executable content or unsafe schemes.

Unicode, common accents, protected case, corporate names, name particles and
suffixes are supported. Forward references and type-aware inherited fields work;
`@xdata` records are metadata only. `@preamble`, `@set`, `ids` aliases and missing
parents fail explicitly. Other non-displayed fields do not imply full BibLaTeX
semantic support. Unknown TeX and math remain literal text; no authored command
is executed. See the book guide for exact field aliases and work limits.

Custom CSL, author-in-text and note-style citations, `.bst` files, full
editor/translator formatting and unrestricted macro packages remain unsupported.
No change to fonts, templates, importer behavior or deployed documentation is
included. The Quickstart and book reference mark the new input as available in
development source, awaiting a candidate.

## Verification

Local verification before full CI:

- All 118 native core/document tests pass, including seven existing CSL-JSON
  tests and five new BibTeX acceptance tests. The focused suite covers exact
  32-level macro boundaries, duplicate/undefined/cyclic inputs, repeated-graph
  expansion, malformed UTF-8, BOM/CRLF, literal links, dates and output retention.
- Equivalent synthetic JSON/BibTeX catalogs produce identical reference records,
  hosted document trees, search and web/PDF text; only source revision metadata
  differs. Raw catalogs are not copied unless explicitly linked.
- Strict Rust Clippy passes. The modified engine documentation passes deep and
  strict validation (61 routes and 33 examples).
- `check-book.mjs` passes relocated file browsing in Chromium and WebKit, with
  network requests blocked and with JavaScript enabled/disabled. It exercises
  both JSON and BibTeX editions.
- The actual CLI builds the synthetic six-page website and nine-page PDF with
  an empty tool PATH. The first offline attempt correctly reports that the
  matching rc.28 compiler is absent; ordinary acquisition then succeeds and the
  subsequent offline build succeeds. Independent Poppler extraction verifies
  citations, all four references and PDF/content revision equality. All 13 font
  subsets are embedded and Unicode mapped. The bibliography page was visually
  inspected for text, wrapping and links.

Development checks initially caught the parser's permissive date API, expected
revision-only differences in parity assertions, and escaped URL handling. These
were fixed before qualification; no runtime deadline or retry policy changed.
A direct `--target file` attempt on a portable manifest correctly rejects the
renderer mismatch; this change does not add a new portable-to-rich CLI route.
The existing Next-image adapter supplies hosted book coverage instead. A local
check additionally uses that same library adapter, then the published rc.28 rich
renderer with an empty tool PATH/offline mode: six routes retain citation links
and all four entries after relocation, in Chromium and WebKit at 1280/390 pixels,
with zero browser errors or attempted network requests.

Full CI also exercises the new `.bib` source through a prefixed Next image and
adds real PDF acceptance on Linux x64/ARM64 and rootless Podman. The optional
Wasm manuscript suite includes an additional BibTeX case. Do not infer those
results from local checks; record the actual source run before merging.

## Upstream metadata drift found during qualification

The first source head `28ff8aa` starts CI `47719345569` and PDF feasibility
`47719345561`. The latter rejects `LICENSE-MANIFEST.json` during pinned-input
acquisition, before compilation (first observed job `146303373864`). The mutable
upstream Pages URL returns 3564 bytes with SHA-256
`29d208149b62325261c87b260f24d5599fdc74a3ea8be6df0e0dfcb87f4b61e3`, instead of the
reviewed `2fcf3ab799a5542f3082154abb5b5e8f975357d5d52b43b5efc49d8ef346072b`.
Its `correspondingSource` now points to upstream engine
`2026-6890bd20ebd9bc85`, while this toolchain intentionally retains
`2026-f5d94438a7c75a23`.

The immutable `public/wasmtex/2026/LICENSE-MANIFEST.json` at the already-pinned
upstream commit `1334ff2f6df172fbbb2dfee11dfafebc8b921817` matches the original
3564-byte SHA-256 exactly. Only that download URL changes. Independent downloads
verify all five engine entries against their existing byte lengths and hashes.
Compiler/format bytes, matching-source archive, approved terms, and checksum,
retry and timeout enforcement remain unchanged. All nine existing download
regressions pass. This corrects acquisition provenance; it does not accept the
new upstream manifest or silently update the compiler.


The next head `ef98f4f` exposes the expected stale-review gate in PDF run
`47720204297`, job `146305858801`: the URL-only lock change also changes bound
inventory fingerprints. Regeneration from the preserved original archives
changes only `runtimeLockSha256` in each of the three source inventories. A dated
acquisition review refreshes those hashes, the runtime lock and the explanatory
review document; all component/source/license selections and conditions remain
unchanged. Full archive-backed replay matches the resulting reviewed inventory
exactly: 65 packages, 143 notices and 14 linked components. All 52 source-verifier
failure tests pass. Neither failed run is represented as successful qualification.


## Parser boundary findings before merge

Late dependency review at `2cbc2e3` adds two failing regressions: nine date
inputs panic in the upstream parser, and a child's explicit 2022 year becomes
2025 after inheritance. Inputs cover oversized uncertain years, zero months,
non-ASCII numeric digits, whitespace after year signs and overflowing inline
days. These are failures in the new, unreleased BibTeX path; earlier fixture
success does not establish safety for arbitrary catalogs.

The pinned parser is now vendored with its original archive/file hashes and
license notices. Two small source patches validate numeric boundaries before
arithmetic/conversion and preserve explicit publication dates through nested
crossref/xdata. `cli/vendor/biblatex/ZELLIJ-PATCHES.md` records scope and terms.
The other imported files remain unchanged. Existing permissive `date` literals
remain inert text; malformed numeric month/day fields fail validation, preserving
the prior completed export. All 120 core/document tests and 60 upstream parser/doc tests pass locally.
An initial upstream check caught changed empty-field diagnostic precedence;
the patch preserves that behavior and the unchanged upstream test now passes.
CI runs the upstream parser suite as well as the Zellij integration suite.

Source head `2cbc2e3` starts CI `47720877730` and PDF feasibility `47720877724`;
these pre-patch runs cannot qualify the corrected parser. Final source results
must be recorded separately before merge.


## Final source qualification and merge

Source `27f43ceff955d075d2eb7b456b6247c0471798ce` passes all 38 executable
jobs in CI `47722552214` (one conditional job skipped), all nine cached-PDF jobs
in `47722552223`, and documentation workflow `47722552226` (production deploy
skipped). This includes all six native packages, installer lifecycles, rich
file browsing, prefixed Next images, Linux container/Podman PDFs and native
cached-PDF/package-source parity. No failed job was retried to obtain this result.

The showcase report retains 559 expected passes, one passing retry and 177
conditional skips. Its first failure is a rapid-resize focus case in the
unchanged navigation engine. It is **not** counted as a clean browser result;
the [separate follow-up](zellij-overflow-retarget-2026-12-06.md) records the trace,
controlled before/after reproduction and fix.

PR #298 merges as `39e8f468ead7c80f7d07426be9926196d74f47c7`. Its tree
`4d5080d4b339654fdb05f6345629df7a4ac987f4` exactly matches the qualified source;
only the identical merge skips duplicate CI. The
[machine-readable record](evidence/zellij-bibtex-input-2026-12-06.json) retains
run/job results, failures, hashes, package checks and PDF evidence.

The malformed-date regression also passes with release optimizations. The
checksum-verified CI Mac Intel executable passes all nine previously panicking
date cases with an empty tool PATH: malformed numeric fields return exit 2 and
retain the prior export; permissive literal/signed dates build normally. Its
archive is 10,194,827 bytes, 61,573 bytes larger than published rc.28. The inspected
Mac ARM archive is 10,095,082 bytes, 65,176 bytes larger; it is not executed on
the Intel host. Archive growth is approximately 0.6–0.7%, not the CLI cost of
future custom CSL processing.

The ARM64 container bibliography page has the same SHA-256 as the locally
inspected cached-compiler page: `651d42dfa695f6aed41fa5b05b95c18b90137389426573eb03ab0823de260652`.
The synthetic nine-page PDF and content revision match. No candidate, production
deployment or provider verification occurs in this change.
