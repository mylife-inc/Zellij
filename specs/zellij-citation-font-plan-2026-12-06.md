# Citation and font implementation notes — 6 December 2026

Status: native BibTeX input is implemented for the existing numeric presentation;
qualification is in progress. Custom CSL processing and broader fonts remain
preparatory design/prototype work. None of this phase is in published rc.28.
See [the BibTeX implementation record](zellij-bibtex-input-2026-12-06.md).

## Preserve the working book pipeline

`zellij-core/src/book.rs` validates the manifest. `zellij-docs/src/bibliography.rs`
accepts CSL-JSON and BibTeX and resolves numeric citations once in reading order.
Its results feed portable HTML, the hosted document tree, search and PDF TeX.
`book.rs::revision` includes the original catalog bytes. Keep one resolution
pass; independent browser and LaTeX citation processors would drift.

Omitting new settings must preserve current numeric output and existing book
revision behavior. Add `.bib` input alongside `.json`; preserve `[@key]` and
clusters/locators. A local `.csl` style should control both inline citations and
bibliography formatting. Its bytes, dependent-style inputs and locale data must
contribute to reproducibility and PDF invalidation. Do not fetch DOI/URL targets
or silently retrieve remote styles during a build.

## Native processor feasibility

Hayagriva 0.10.1 (MIT OR Apache-2.0) accepts BibTeX through its `biblatex` feature
and CSL-JSON through `csl-json`. It parses user-supplied CSL and exposes a
structured formatting tree. The isolated Rust prototype disables its archive,
uses a repository-owned example style, and produces the same author-year
citation from both formats, sorted references and structured italic text with
an empty PATH. Its stripped Mac ARM probe executable is about 3.1 MB, which is
not a measurement of the incremental cost in the actual CLI.

Primary implementation references:
- https://github.com/typst/hayagriva
- https://docs.rs/hayagriva/0.10.1/hayagriva/
- https://github.com/typst/citationberg

Evaluate this through actual integration tests before selecting it permanently.
Source inspection also finds recursive `crossref`/`xdata` traversal in
`biblatex` 0.12.0 without a visited-node guard (`src/lib.rs`,
`resolve_crossrefs`). Validate dependency graphs and depth before calling its
resolved parser; the successful ordinary-input prototype does not establish
malformed-input safety.
Its optional bundled styles/locales have separate CC BY-SA notices; keep those
notices if selected. The Rust library licenses do not describe those data files.

Use the structured result, not its HTML writer: map escaped text, emphasis,
small capitals, superscripts/subscripts, safe hyperlinks and block/indent/aligned
fields into a shared representation for HTML, hosted trees, search and TeX.
Never pass authored TeX or arbitrary markup through as executable output.

Required cases include BibTeX string macros, cross-references, protected case,
Unicode and accents; duplicate/missing IDs and malformed files; numeric and
author-date styles, disambiguation, ordering, locators, note styles, uncited
entries, local dependent styles/locales and styles without a bibliography.
Bound input size/depth and reject cycles or missing dependencies with a useful
error rather than silently falling back. Preserve the old output on failure.
Check the processor's actual supported CSL behavior instead of promising every
style is perfectly reproduced.

## Fonts

Current PDF family choices are Latin Modern serif/sans, Libertinus and Amiri.
The web engine already ships more families. Start the expanded catalog with
matching body and display choices such as Source Serif, IBM Plex Sans,
Cormorant and a monospaced family. Confirm actual glyph coverage, four style
faces, license/provenance and embedding before documenting support.

Prefer a checksum-pinned downloadable font pack under ZELLIJ_HOME to growing
the CLI with every font. Reuse cached downloads offline and place only selected
fonts in generated web/PDF output. Keep the existing defaults working without a
new download. Specify cold/offline errors and font selection in both web and PDF;
retain an explicit print-only override where desired. User font installation,
Node, Python and Docker must not become prerequisites for these choices.

Acceptance must include real cached-PDF typesetting, extracted text, embedded
fonts and visual inspection, plus rich file:// and hosted output. Include
multilingual and missing-glyph cases, deterministic regeneration, relocatable
output, failed-update preservation, native platform checks and package size.

## Delivery sequence

1. Native bibliography input and style resolution plus shared output adapters.
2. Font pack and coordinated web/PDF selection.
3. End-to-end fixtures, books/Quickstart documentation, then a candidate release
   with the resumable publisher and independent public-download checks.

Importer compatibility, Kie refinement and the joint universal-section syntax
conversation follow in the owner's order. This note does not authorize a stable
1.0 release or claim the historical browser causes have been resolved.
