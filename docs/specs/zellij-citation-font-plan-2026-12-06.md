# Citation and font implementation notes — 6 December 2026

Status: native BibTeX input is implemented for the existing numeric presentation;
it is qualified and merged through PR #298. [Custom CSL processing](zellij-custom-csl-2026-12-06.md)
is qualified and merged through PR #301. Broader fonts pass local feasibility;
CLI integration remains next.
None of this phase is in published rc.28.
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
an empty PATH. Its stripped Mac Intel probe executable is about 3.1 MB, which is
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
Cormorant and a monospaced family. The later [feasibility record](zellij-font-feasibility-2026-12-07.md)
checks six faces per family, including light and light italic, and retains an
unsupported combined-shape finding. Confirm actual glyph coverage, per-face
shape compatibility, license/provenance and embedding before documenting support.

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

## Integration details confirmed after native BibTeX input

Keep the guarded `biblatex::Bibliography` available to the future style path.
The numeric adapter's internal JSON projection intentionally contains only its
current displayed fields; feeding that projection into CSL would discard fields
such as editors, translators and entry-type semantics. Preserve original CSL-JSON
objects and pass guarded BibLaTeX entries through Hayagriva's typed importer.
Hayagriva's generic EntryLike bound is not exported from its private CSL module;
use a shared local macro/dispatch path for its two concrete input types, or
normalize through a fully specified, tested type mapping rather than dropping
metadata just to simplify a generic helper.

A style result needs a structured, bounded representation in the publication
model: text and formatting, safe links, blocks/indent/alignment, and reference
identity. `ElemMeta::Entry` identifies individual citation items after sorting;
retain that mapping for links. Treat Typst `Markup` as inert text and handle
`Transparent` locator nodes explicitly. Do not forward the processor's HTML
writer into either web or TeX output. One occurrence record per citation is
necessary: repeating the same marker can render differently under a note/ibid
style. Preserve footnote reading order separately from document event order.

Validate XML size, nesting, entities/DOCTYPE policy and macro graph work before
rendering. Citationberg's macro lookup recursively searches other macros, so
cycle detection and repeated-path budgets are needed for CSL too. Resolve local
dependent styles and locale inputs under content-root guards, hash every input,
and reject unresolved dependencies rather than fetching them. Styles without a
bibliography need an explicit route/link policy rather than an empty broken page.
These are implementation constraints and prototype observations, not shipped
custom-style support.

A second isolated release-mode prototype passes four synthetic behavior checks:
repeated note citations become a title then `Ibid.`; a style with no bibliography
returns no bibliography; sorted clusters retain original item identities
(`ElemMeta::Entry` reports indices 1,0 after sorting); page locators survive; and
hidden citation items contribute uncited entries without visible citation text.
These checks exercise the library API, not Zellij's adapters or a shipped feature.
The primary CSL 1.0.2 specification was checked at
https://docs.citationstyles.org/en/stable/specification.html and the pinned API
at https://docs.rs/hayagriva/0.10.1/hayagriva/.

Concrete integration cautions from the current source:
- `bibliography::references` currently expands each marker independently into
  numeric pulldown-cmark events. Style output must be indexed by occurrence, not
  only by reference ID or the raw marker string.
- The reading-order pass follows footnote references, whereas rendering walks
  event order. Preserve both identities. In note styles, a citation already
  inside a footnote must not generate a nested footnote; share the final note
  number with the processor. Link identities must survive cluster sorting and
  collapsed numeric ranges.
- The numeric adapter requires a title for accessibility and display. Some CSL
  item types legitimately omit one; do not accidentally force numeric-only
  validation or discard editor/translator/original-date metadata in style mode.
- Keep numeric default serialization/revision unchanged. Add optional resolved
  style inputs and output only when requested. Plain search text should derive
  from the same styled tree as HTML/HAST/TeX.
- A locale catalog is data with its own notices. Prefer a compact pinned default
  locale and explicit local overrides to embedding thousands of style files.
  Never resolve independent-parent URLs by silently fetching during a build.
- After XML/graph bounds, still evaluate worst-case disambiguation and citation
  counts. The existing 10,000-entry numeric limit alone is not evidence that all
  style processing is acceptably bounded.

Before implementing adapters, inspect the hosted validated-document schema as
well as portable HTML/TeX. Prefer fixed CSL formatting classes/tags to passing
raw style HTML or arbitrary inline CSS. Verify small capitals, sup/subscript,
hanging indents and aligned bibliography labels in every output. Styles with no
bibliography must not create links to nonexistent entries. Note numbering must
share the ordinary Markdown footnote sequence, including citations already
inside notes.

For font integration, distinguish content revision from rendering inputs:
`Publication.revision` currently excludes presentation overrides. Keep that
contract while including selected font bytes/pack versions in the print/build
fingerprint so a changed font cannot leave a stale PDF. `pdf::Font` and
`print_language.rs` currently bind supported print faces; engine font stacks and
WOFF2 assets live under `themes/`. New downloaded families must not rely on
system-installed faces or variable-font conversion on the user's machine.

Platform clarification: `file` identifies the native prototype as x86_64; the
earlier Mac ARM label was incorrect. The size observation is for that isolated
Mac Intel probe, not a measurement of the incremental CLI cost.

## 7 December implementation checkpoint

[Custom CSL integration](zellij-custom-csl-2026-12-06.md) is qualified and merged
through PR #301, including the bounded original-input adapters and shared output
model described above. Its exact supported boundaries and retained failures are
recorded there. The earlier feasibility prose remains a dated design baseline.

[Expanded font feasibility](zellij-font-feasibility-2026-12-07.md) now verifies
four candidate families and 24 original faces in real cached PDF and offline
browser loading, retaining the initial 16-face proof and combined-shape limits. That record includes provenance, sizes and the current source
integration map. Downloaded packs, shared selections, actual rich output and
native-platform qualification are still to implement before the next candidate.
