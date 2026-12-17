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
