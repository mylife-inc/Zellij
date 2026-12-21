# Pre-1.0 roadmap — 6 December 2026

The owner expanded the required pre-1.0 scope on 6 December. This supersedes
older statements that citation/font, importer and theme enhancements were only
optional expansions. Completed implementation and dated failure evidence remain
valid. Stable 1.0 must wait for this sequence and an explicit release decision.

## Agreed order

1. **Browser reliability.** Investigate the retained WebKit resize/frame stalls
   and Chromium documentation readiness timeout. Use controlled failing cases,
   preserve original evidence and distinguish product fixes, runtime mitigations
   and test diagnostics. Do not close a finding from passing retries alone.
2. **Books: bibliography, citation styles and fonts.** Add BibTeX input, support
   user-selected citation styles and broaden font selection. Define supported
   authoring inputs and web/PDF parity, including cached/offline operation and
   missing-input errors. Record unsupported cases explicitly.
3. **Imported generators and plugins.** Expand import compatibility beyond the
   documented current subset. Inventory actual unsupported constructs, prioritize
   common generator/plugin patterns and verify converted content and assets with
   repository-owned fixtures. Do not silently drop unsupported source content.
4. **Kie visual refinement.** Refine the existing theme against an inspectable
   reference, retaining responsive behavior, accessibility and offline operation.
   Do not claim a pixel-identical result without visual verification.
5. **Universal-section design discussion.** Brainstorm with the owner before
   implementation: syntax in `.md` and `.mdx` for composing sections, layout,
   typography, media, styling and interactions. Clarify which effects and custom
   components are supported and how syntax maps to web, offline and print.
6. **Theme refinement.** Enhance existing themes following the agreed section
   model, with concrete visual review across desktop/mobile and light/dark modes.
7. **Left-panel appearances.** Add multiple sidebar looks, including configurable
   background colors, with clear configuration and responsive examples.

## Release and verification boundaries

Current published candidate: v0.2.0-rc.28. No stable 1.0 release is authorized by
this roadmap. Candidate versions may accompany substantive completed changes;
the next actual candidate must exercise full tagged publication through the
new resumable publisher and independent public-download acceptance.

Provider and external-runner verification stays at the end as previously agreed.
Vercel remains deferred. WinGet catalog review is external. Future retirement or
sealing requires a fresh inventory and preservation of required distributions,
corresponding PDF sources, notices and failure history.

Browser recovery is qualified and merged through PR #296; the later
[overflow-focus correction](zellij-overflow-retarget-2026-12-06.md) lands through
PR #299 with 562 browser cases passing without retries. Original native and
hydration causes remain tracked separately. [Native BibTeX input](zellij-bibtex-input-2026-12-06.md)
is qualified and merged through PR #298, covering the existing numeric web/PDF
presentation. This completes one part of the book phase.

[Native custom CSL adapters](zellij-custom-csl-2026-12-06.md) are qualified and
merged through PR #301. Its retained browser retry leads to the separately
qualified fixture correction in PR #302 (564 expected browser outcomes and zero
retries). The [PDF font-shape follow-up](zellij-pdf-font-shapes-2026-12-07.md)
qualifies through PR #303, correcting the gap in the earlier font-fidelity
assertions with all 38 source/nine PDF jobs passing.
[Expanded font delivery](zellij-book-fonts-2026-12-07.md) is now qualified and
merged through PR #305 with all 38 source/nine PDF jobs passing. Four immutable
original font packs are published separately from the CLI; the actual Mac
package verifies anonymous acquisition and offline PDF reuse. An existing
guest-memory growth defect found during that work is corrected in PR #306,
qualified on all 38 source/nine PDF jobs and merged as `47c22cb0`.
Importer compatibility begins in PR #307
with preservation of literal quoted/list code and a fresh-install Shiki pin,
qualified on all 38 source jobs. Nested Material structure and explicit
interaction-loss reporting qualify in PR #309 with all 38 source jobs passing
on attempt 1; all 914 local workspace tests also pass. MkDocs configuration inheritance, stricter navigation preflight and
broader plugin support remain next. Later visual and section phases remain
planned, not implemented.
Rc.28 remains the published candidate.

## 16 December · importer compatibility

The [MkDocs increment](zellij-import-mkdocs-2026-12-16.md) in PR #310
passes all 38 executable CI jobs across two attempts. It addresses the
inherited configuration, malformed navigation and missing
snippet behavior recorded in PR #309. It also covers local page-relative
bases, alternate Markdown suffixes and plugin reporting. The new comparison
checks rendered source samples against MkDocs. The remaining inventory
includes VitePress file and code imports, Docusaurus containers, Jekyll
includes and Hugo shortcode links. Preserve Kie refinement and the joint
universal-section syntax discussion in their agreed order. No release change.

## 17 December · Shared content and callouts

The [import increment](zellij-import-includes-callouts-2026-12-17.md)
covers the first two follow-ups from 16 December. Imported pages retain
local shared prose and code examples. Standard admonitions become nested
Zellij callouts. The final local workspace passed 939 tests with five
ignored. Both examples were checked from disk in two browsers, including
search and navigation. These features require a development build after rc.28.

Continue with literal local template includes and internal shortcode links
before the planned visual work and the joint Markdown/MDX syntax discussion.

## 17 December · Local fragments, links and platform styling

PR #314 covers the last two importer follow-ups from the 16 December
inventory. At `a110c214`, local includes become snapshots on selected
pages. The converter checks paths, recursion, depth and aggregate input
before publishing anything. Internal `ref` and `relref` destinations resolve
against the content tree before normal route and heading mapping. Unsupported
expressions remain visible for review. The importer does not run source
templates or plugins. See the [conversion guide](../../docs/zellij-docs/content/02-cli/convert.mdx).

At `30b5643b`, the platform theme draws an original horizon in text-only
glow heroes. An authored visual, spacing setting or alternate background
takes precedence. A narrow hero reserves space below the actions, and the
adjacent statistics use a single column on small screens. The desktop
menu remains centered. This is a visual interpretation using local
styles. See the [theme guide](../../docs/zellij-docs/content/01-guide/themes.mdx).

### Verification

- Before the importer fix, five new cases failed. All 42 focused tests
  passed after the fix. The full workspace passed 946 tests with five
  ignored. Formatting, lint and the rendered conversion suite passed.
- The two guide examples built as file sites. In both browser engines,
  search found the nested fragment and internal links reached the explicit
  heading and returned to the handbook without network requests.
- The locally compiled file renderer passed the API starter in both
  browser engines in light and dark modes at ten widths from 320 to
  1440 pixels. Checks covered layout, overrides, FAQ, mobile menu and
  navigation. The narrow-screen revision moves the sun clear of the
  text. No remote artwork is required.
- Strict documentation checks passed across 61 routes.
- Documentation run `50160965313` passed validation. Both browsers
  opened all three new or updated sections through search in the
  checksum-verified site artifact.
- CI run `50160965342` passed all 38 executable jobs on the first attempt
  at `30b5643b`, with one conditional skip. The browser report recorded
  564 expected results and 181 skips with no unexpected or flaky outcomes
  and no retries.

The next step is the joint Markdown/MDX syntax discussion before changing
the universal section. No stable release decision has been made. The
published candidate remains rc.28.

## 19 December 2026 · Universal section authoring

The authoring discussion established the [section design and advanced
preset requirements](zellij-universal-sections-2026-12-19.md). The three
authoring forms share one model. Require an inheritable preset and tested
guide examples for each advanced pattern. Preserve existing YAML. Treat
compact YAML as a possible later shorthand.

The first development implementation adds shared section parsing to guide
and prose files. It covers generic stacks and grids, hero and glow, bento,
local settings, explicit spans and rows, nested sections, action links and
image shorthand. See [Sections in Markdown](../../docs/zellij-docs/content/03-sections/authoring.mdx).
The benchmark preset derives dependent controls from one table, preserving
the full data for static reading and print. Remaining work includes generic
choice bindings, multiple views, the rest of the advanced catalog with
complete guide examples, and portable and PDF output.
Follow section implementation with [single-document HTML and PDF
compilation](zellij-universal-sections-2026-12-19.md#single-document-compilation)
before completing the remaining visual work. The published candidate
remains rc.28.

Local development verification for this first implementation

- Engine type checking, all 608 tests, the package build, deep strict
  validation of 62 routes and the production documentation export passed.
- The browser preservation check exercised the new comparison and action
  links. It verified 46 original and 16 added routes, 282 original heading
  IDs, 82 compatibility mappings, 29 identical images and search. There
  were no captured browser errors.
- A three-route synthetic file export passed in Chrome and WebKit with
  network requests blocked. Checks included multiple independent charts,
  missing combinations, full tables without JavaScript and in print,
  explicit grid placement, 320–1500 pixel widths, links and indexed text.
  Browser print checks do not verify the PDF compiler.

### 19 December · Interactive authoring in development

The ten additional patterns have working rich renderers. See the
[interactive guide](../../docs/zellij-docs/content/03-sections/interactive.mdx)
for four-viewpoint rotation, multi-image finishes, focus stops, two
model comparisons, an adjustable image comparison, film highlights,
hotspots, layers and video chapters. Together with the benchmark and
asymmetric grid, all twelve catalog patterns have live examples.

The plain section form can group nested content by choice or connect
one local measurement table to two controls and multiple bars and facts.
This is intentionally bounded. General scripts and arbitrary cross-page
state are outside the model. Stories require a supported media format
and enough room. The film renderer checks the actual duration at playback.
The image divider falls back to separate images when aspect
ratios differ. It cannot determine whether two photographs share a crop.

Validation of the development code

- 628 tests across 55 engine test files and TypeScript checking passed.
  The interactive guide contributes 34 fenced examples, with matching
  at-sign and MDX overrides, as well as live colon examples.
- Verified all 63 documentation routes in deep strict mode. The production
  export includes a dedicated check for selection, model columns, labels,
  keyboard dismissal, print and synchronization of facts with bars.
- The [file-export browser suite](../../engine/scripts/check-interactive-sections.mjs)
  exercised the guide with Chromium and WebKit, with network blocked.
  Tests covered photo selection and fragment links, hidden panels in print,
  no-JavaScript reading, captions, narrow screens, model and wipe controls,
  points, film dismissal, layered fades and seeking in both directions.
  The file exporter embeds local VTT tracks from its staged inventory.
  Hosted output retains separate caption resources.
- The next milestone below covers file compilation. Whole-project portable
  and book integration, compact YAML and visual refinement remain.

### 19 December · Single documents in development

The CLI and renderer now support the two HTML forms, file PDF and a strict
YAML prose input. See the [CLI walkthrough](../../docs/zellij-docs/content/02-cli/compile.mdx).
Tests used a local development package in an isolated cache. These features
are unavailable in the published rc.28 packages.

- [Single-document acceptance](../../engine/scripts/check-single-document.mjs) passed
  on macOS x64. Zellij ran offline with an empty executable search path.
  It produced byte-identical HTML through both commands. Chromium and WebKit
  opened the isolated file and exercised choices, math, local images and
  navigation with network blocked. An invalid expression failed without
  replacing the previous file. Real cached LuaHBTeX output included every
  comparison row and both choices as selectable text. Tested MDX and YAML
  with spaces and Unicode in working paths. A separate empty-cache run
  rejected offline acquisition, fetched the development package from a
  loopback fixture and generated identical HTML.
- Type checking and all 648 engine tests passed. The 34 authoring snippets
  exercise both the rich and reading paths. The production site passed deep
  strict checking on 64 routes. The browser verified 282 original heading
  IDs, 82 compatibility mappings and 29 original image files.
- Rust CLI unit tests passed (166 passed, five ignored). The document
  library passed 119 tests. Clippy passed on all targets of both packages.
  Two fake runtime probes exceeded their time limits during the initial
  concurrent build. All 20 runtime checks passed in the serial and parallel
  reruns. The cause of those two timeouts is unconfirmed.
- Before release, exercise the actual distribution packages on all targets.
  Complete source position mapping through lowered sections and test full
  book and portable builds separately from one-file rendering.

### 20 December · Product page sections in development

Fourteen [product patterns](../../docs/zellij-docs/content/03-sections/products.mdx)
join the original twelve. The parser and CLI share a catalog of 31 Markdown
openings, including five starting points. The nine editable YAML snapshots
retain their original generation path. The [design record](zellij-universal-sections-2026-12-19.md)
maps each addition to a concrete authoring rule.

- Type checking and 662 engine tests passed. The [collection tests](../../engine/packages/zellij/src/content/section-collection.test.ts)
  compare the colon, at-sign and MDX forms with the settings on the base.
  They also change a default, override it locally and remove the override.
  The standalone compiler checks the assembled Markdown examples with the
  same media and literal attribute validation as a single-file build.
- The development CLI passed 166 unit tests, with five ignored, and 47
  targeted integration tests. Clippy passed on all targets of the CLI
  and core packages. The longer preset list exposed a panic on a closed
  pipe. A subprocess regression check now covers readers that exit early.
- Deep strict checking, production export and rich file export passed on
  65 routes. The hosted browser test verified 282 original heading IDs,
  82 compatibility mappings and 29 byte-identical images. Chromium and
  WebKit exercised both interactive reference pages in the rich file export.
- The [product browser test](../../engine/scripts/check-product-presets.mjs) verified
  the standalone page with scripts enabled and disabled in both browsers.
  Checks include keyboard control, focus return, filtering, print, 320 px
  layouts, looping playback on request and reduced motion. A direct link
  to a detail heading used to select the pre-hydration copy and leave the
  panel closed. Both browsers now open the panel after enhancement.
- A single Markdown page combining all 26 specialized patterns rendered
  in Chromium and WebKit with external requests blocked. Checks found
  no missing images, broken fragment links or duplicate IDs. The three
  caption tracks loaded. Changing a gallery filter kept the selection
  in a separate finish picker. Recompiling the source archive in a
  clean directory with `zel compile` produced the same bytes as `zel html`.
- The [single-document checks](../../engine/scripts/check-single-document.mjs)
  compiled the fourteen examples together for PDF using a local PNG in
  place of the web illustrations. Extracted text preserved the selected
  and hidden content in order. The current PDF path accepts PNG and JPEG.

This work uses local development builds after rc.28. The next integration
targets are portable site builds and whole-book manuscripts. Compact YAML,
source mapping, theme and sidebar work, and package qualification remain.

### 20 December · Immersive Markdown presets in development

The [five new recipes](../../docs/zellij-docs/content/03-sections/immersive.mdx)
bring the catalog to 36 openings. The stage tests compare Markdown, at-sign
and MDX forms against the same source and check reading order and invalid input.
The [offline browser checks](../tests/page-studies/check.mjs) exercise a
repository-owned complete page in Chromium and WebKit at 1280 and 390 pixels,
including reverse seeking, animation controls, disabled scripts and print.

- Type checking and all 675 engine tests passed. The CLI passed 166 unit
  tests with five ignored, 47 targeted integration tests and Clippy.
- Strict checking and rich file export covered 66 routes. The production
  build and preservation run kept 46 original routes, 20 added routes,
  282 original heading IDs, 82 compatibility mappings and 29 original images.
- The new guide was exercised in both browser engines at 1460, 390 and
  320 pixels. The narrowest reading column uses the linear fallback.
  No public release or production deployment is implied by these checks.

### 21 December · Compact catalog sections in development

The original 23 catalog examples now provide both Markdown and YAML source
tabs next to the preview. The [guide](../zellij-docs/content/03-sections/compact.mdx)
covers the grammar, rows and card options. Rich sites accept compact named
files in `content/sections/`, including MDX. Expanded YAML remains supported.
The loader checks that the two forms of each paired example agree. Static
HTML documents may link to another HTML filename in the same directory.

### 21 December · Portable reading, YAML presets and themes

- `fbfa36a0` and `cccb38bb` add the responsive campaign layout and
  offline browser tests for one-shot media and gallery navigation.
- `aac8763c` adds a native reading pass for portable Markdown sites and
  whole books. Both print routes use the same manuscript. The tests build
  the source examples for every opening in the embedded catalog.
- `2363b18f` adds [universal YAML](../zellij-docs/content/03-sections/authoring.mdx)
  and a paired, live example. One mapping or a list can be compiled to HTML
  or PDF, or referenced as a named section in a rich site.
- `29801052` adds Blueprint and Orchid. Light and dark text, links, actions,
  headings, all five sidebar styles, phone drawers and short viewports
  were checked. The theme menu now measures the entire header.
- `c958460f` and `caf0fa64` attach source coordinates to schema errors for
  directly authored YAML and front matter values. A malformed grid example
  reports the value of `columns` on line three, column ten, without a
  synthetic index on a single mapping.

Tests passed for the engine, Rust documentation crate, focused CLI
workflows and theme/navigation suites. Both local documentation builds
passed. The preservation run retained the original routes, headings,
compatibility mappings and images. See [project context](../ZELLIJ_CONTEXT.md)
for the counts.

Remaining work before the next candidate

1. Preserve source locations through Markdown and YAML expansion, including
   nested presets, shorthand rows, page overrides, rich rendering and
   deep reference checks. Avoid fabricated positions for missing fields.
2. Qualify the development CLI and matching renderer packages on supported
   platforms, including cached and offline generation. Confirm the new
   catalog and bundled CSS agree with the release assets.
3. Publish the next candidate after qualification. Keep stable 1.0 gated
   and leave outstanding live provider verification until the end.

### 21 December · Authored positions and the documentation home

The first item above is implemented in `e2049f4e`. Normalized values retain
authored positions where one exists. The deep checker falls back to labeled
body coordinates for generated lines. The single-page compiler also reports
positions for links and missing fragments. See [the check guide](../zellij-docs/content/02-cli/check.mdx).

The documentation homepage now demonstrates the responsive hero stage and
showcase tiles from `29e833b3`. The palette click correction in `d36cb910`
has passing Chromium and WebKit coverage. The [project context](../ZELLIJ_CONTEXT.md)
records the local checks and initial probe timeout.

The next gate is cross-platform qualification of
[rc.29](releases/v0.2.0-rc.29.md) in [PR #315](https://github.com/mylife-inc/Zellij/pull/315).
After qualification, verify the tagged publisher and public downloads
independently. Keep stable 1.0 gated and live provider checks last.

### 21 December · Candidate published

[PR #315](https://github.com/mylife-inc/Zellij/pull/315) qualified on the
six native targets. The merge and tested branch have the same tree.
[Source evidence](evidence/zellij-rc29-source-2026-12-21.json) records
the Mac runner cancellations, later successful execution, PDF checks
and browser results. The [rc.29 release](https://github.com/mylife-inc/Zellij/releases/tag/v0.2.0-rc.29)
and its mirror now carry matching distributions. The release workflow
runs public installation checks independently of source qualification.
Stable promotion remains a separate decision. Keep live provider
verification last and leave Vercel deferred.
