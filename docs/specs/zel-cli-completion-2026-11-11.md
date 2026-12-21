# CLI completion gates — 2026-11-11

**Current checkpoint — 2026-11-26:** rc.24, its owned installation channels and
production documentation are published. The [source/help/test audit](zellij-cli-completion-audit-2026-11-26.md)
finds handlers for all documented command families; it separates implemented
scope from historical findings, optional extensions and deferred external
acceptance. The [current readiness table](zellij-readiness-2026-11-21.md) is the
backlog. The following checkpoints and surface table are retained as history.

**Historical rc.11 distribution status — 2026-11-18.** The candidate, Homebrew,
Scoop and verified guides are published. Documentation PR #208 merges as
`79de857`. All source/release/public-artifact, managed lifecycle/upgrade and
consumer checks pass. PR #209 completes reviewed rc.10 retirement: two releases,
54 assets, two tags and 26 image versions removed; all 39 current manifests,
3,771 excluded build-history versions and both CodeSeal releases retained.
Independent inventory `44433078378`, fresh-pull HTTP `44433082092` and fresh anonymous
public downloads pass. See [retirement evidence](evidence/zellij-rc11-image-retirement-2026-11-18.json).
Production hosting and live providers remain deferred; additional installation
channels remain separate work. No stable 1.0 or zero-bug claim.

**Earlier 2026-11-18 publication checkpoint — migration in progress**

The immutable rc.11 tag is `1f8232b`, following preparation PR #207 and all
32 source CI jobs in `44415698968`. Normal release preflight passes 817 Rust
and 527 engine tests; full and production dependency audits report zero findings.
All 37 jobs in release run `44423006473` pass, including all 12 checks of the
final public downloads and images. Both repositories have 27 byte-identical
assets. All 224 public website captures and 46 PDFs/420 page captures match the
reviewed source content and pixels. Together, the managed channels pass eight
public lifecycle cases and eight actual rc.10-to-rc.11 upgrades; the standalone upgrade
also matches the verified archive bytes. Documentation PR #208 passes all 32
source CI jobs and six build-only consumers on `d1daba6`. Merge, replacement
acceptance images and scoped rc.10 retirement follow; see [the release evidence](evidence/zellij-rc11-release-2026-11-18.json).

The composer now includes responsive nested layouts, direct/provider video,
caption/transcript links, layered backdrops, semantic content, selectors,
feature explorers, bounded scroll stages and video stories, and inline reuse of
eight built-in section types. Nine editable presets ship in the CLI's embedded
authoring model. Technical/study books, shared web/PDF publication, equations,
citations, glossary/index, print styles and five print languages are implemented;
the nine current website/book archive identities remain unchanged.

Homebrew, Scoop and native installers are the owned delivery channels. WinGet
and additional package channels remain separate work. Production-domain migration,
Fly/S3 and external CI-runner verification remain deferred; Vercel live acceptance
remains explicitly user-deferred after payment was required. Broader importer
fidelity, unrestricted MDX/animation composition and other documented limits are
not silently promoted to supported features. The active composition guide states
its bounds and reading fallbacks; no zero-bug or stable 1.0 claim is made.

**2026-11-16: print-style authoring verified (source rc.10)**

`pdf.style` now customizes accent, serif/sans body and cover/chapter-title fonts,
chapter openings, line spacing and margins. Defaults retain the existing design;
PDF settings stay separate from the manuscript revision. CI rejects older pins
before writes. Implementation `887dde9` and recipe-pin correction `c8893da` pass
all 32 CI jobs in `43946832641`. Local checks pass 806 Rust tests (five hosted-only
cases ignored), 103 helper tests and warnings-denied Clippy. Hosted engine tests
pass 491 cases; showcase passes 418 without retries (140 conditional skips).

All 30 existing TeX sources and 312 page captures match reviewed rc.9. Forty-two
PDFs include 101 new styled captures; technical native/Next output and study
output match across their runtimes. Six representative reviewed pages are retained.
Watch mode verifies style-only rebuilds, and minimal static/Next images serve
matching PDFs without the LaTeX toolchain. The initial recipe-pin CI failure and
local comparison correction remain in the evidence. Public rc.9, templates,
engine runtime inputs and production hosting remain unchanged. Multilingual/RTL,
custom font inventories and remaining installation work follow; live providers
stay deferred. [PR #194](https://github.com/mylife-inc/Zellij/pull/194) carries this verified change.

See [the contract](zellij-print-style-2026-11-16.md) and [verification evidence](evidence/zellij-print-style-2026-11-16.json).

## rc.9 publication — 2026-11-16

PR #191 merges as `f03f803`, matching reviewed `7071bb9`; implementation and
workflows match tested `abc556a`. All 32 source CI jobs pass. Normal release
preflight passes 802 Rust and 491 engine tests before the immutable rc.9 tag.
Release `43825155269` passes all 37 jobs. Both repositories publish 26 matching
assets, including all eight templates; the five older archives retain their bytes.
Twenty-four public PDFs/224 page captures and 170 website/navigation captures
match their reviewed source baselines.

Homebrew (`091c679`) and Scoop (`1cb8a6b`) publish verified rc.9 recipes. All
eight public lifecycle cases and eight actual rc.8-to-rc.9 upgrade cases pass,
as does an isolated standalone upgrade. Documentation CI `43827537521` passes
all 32 jobs at `ab2377c`, and all six consumer builds pass. Preservation retains
original routes/headings/images; 418 showcase cases pass without retries
(140 conditional skips). The final records-only update changes no runtime,
active guide, template or workflow inputs from tested `ab2377c`.
See [release evidence](evidence/zellij-rc9-release-2026-11-15.json).

Documentation PR #192 merges as `6818ce9`, matching reviewed `d68f4bc`.
Replacement static/Next publications `43832860248`/`43832864233` and both
fresh-pull HTTP checks in `43833094546` pass. The existing development-image
publication `43780204929` remains valid: engine code, Docker configuration,
dependency inputs and its four public digests are unchanged. Scoped rc.8
retirement is complete after 16 exact replacement gates: two releases,
46 assets, two remote tags and 26 obsolete image versions removed.
All 40 current manifest nodes, 3,657 excluded build-history versions and
both CodeSeal releases remain intact. Fresh inventory `43834472434` and
both post-cleanup HTTP checks in `43834478152` pass. Only rc.9 remains in
the two Zellij release channels. See [retirement evidence](evidence/zellij-rc9-image-retirement-2026-11-16.json).

Production hosting and live-provider verification stay deferred. Remaining print
customization and installation channels follow; no zero-bug or 1.0 claim is made.

## rc.8 publication — 2026-11-15

PR #182 merges as `d70e10f`, matching reviewed `599e43e`; implementation and
workflows match tested `0afb807`. All 29 source CI jobs pass, followed by normal
release preflight with 802 Rust and 490 engine tests. Immutable rc.8 release
`43697118925` passes all 35 jobs. Both repositories publish 23 byte-identical
assets, including five template archives; the three existing archives are unchanged.
Twenty-four public PDFs and 224 page captures match reviewed content and layouts.

The owned Homebrew tap (`064be17`) and Scoop bucket (`356856f`) publish verified
rc.8 recipes. All eight public lifecycle checks and eight actual rc.7-to-rc.8
upgrade checks pass, as does the isolated standalone upgrade. Documentation
CI `43698716955` passes all 29 jobs at `9c61a2a`; all six consumer builds pass.
Preservation retains all original routes/headings/images, and 378 showcase cases
pass without retries (140 conditional skips). PR #183's final records-only update
changes no runtime, active-guide, template or workflow input from tested `9c61a2a`.
See [release evidence](evidence/zellij-rc8-release-2026-11-15.json).

Documentation PR #183 merges as `4753953`, matching reviewed `f73f536`.
Replacement static/Next publications `43701099730`/`43701102406` and both
fresh-pull HTTP checks in `43701261554` pass. The existing development-image
publication `43691586062` remains valid: engine code, Docker configuration, dependency manifests and its four public
digests are unchanged. Scoped rc.7 retirement is complete after 16 exact
replacement gates: two releases, 42 assets, two remote tags and 26 obsolete
image versions removed. All 38 current manifest nodes, 3,573 excluded build-history
versions and both CodeSeal releases remain intact. Fresh inventory `43701809747`
and both post-cleanup HTTP checks in `43701811954` pass. Only rc.8 remains in
the two Zellij release channels. See [retirement evidence](evidence/zellij-rc8-image-retirement-2026-11-15.json).

Production hosting and live-provider verification stay deferred. Remaining print
customization and installation work follow; no zero-bug or 1.0 claim is made.

The **documented CLI command surface is implemented**. Live deployment-provider
and external-runner acceptance remains incomplete. The user explicitly moved
deployment verification to the end and authorized cutting a CLI release with
updated documentation on 2026-11-11. This page separates implementation,
release checks, deferred acceptance work, and format boundaries.
**2026-11-14: v0.2.0-rc.7 is published** at immutable tag/merge
`f3d55f6`. All 33 jobs in release `43646140679` pass. Both release repositories
have 21 byte-identical assets; all three template archives retain their previous
bytes and versions. Six public native installs and both Linux image checks pass;
16 public PDFs/128 page captures match the reviewed content and pixels.
Shared equations, theorem/proof blocks, numeric citations, glossary/index,
responsive focus fixes, Scoop diagnostics and generated-CI runtime selection
are included. The actual standalone rc.6-to-rc.7 upgrade passes.

The owned Homebrew tap at `ebdcc19` and Scoop bucket at
`0d57926` publish the attached, verified rc.7 recipes. All four public
lifecycle checks and all four actual rc.6-to-rc.7 upgrade checks pass for
each channel. The upgrade checks verify both installed CLI versions and
portable builds; they use actual HTTPS release archives. See
[release evidence](evidence/zellij-rc7-release-2026-11-14.json).
Documentation/consumer migration and scoped rc.6 retirement are complete.
Production hosting and deferred live provider checks are unchanged.

PR #176 merges as `eae65fb`, matching reviewed tree `e3f7014`. Replacement
static/Next publications `43651607322`/`43651609913` and both fresh-pull HTTP
checks in `43651756802` pass. Scoped rc.6 retirement is complete after 16 exact
replacement gates: two releases, 40 assets, two remote tags and 26 obsolete
image versions removed. All 38 current manifest nodes, 3,517 excluded build-history
versions and both CodeSeal releases remain intact. Fresh inventory `43652529198`
and both post-cleanup HTTP checks in `43652531820` pass; only rc.7 remains in
the two Zellij release channels. See [retirement evidence](evidence/zellij-rc7-image-retirement-2026-11-14.json).

## Next-image PDF delivery increment — 2026-11-14

PR #180 merges as `5ed3aeb`, matching verified `6804917`. PDF-enabled portable
books now work with `zel ni`, saved `zel pub` and shared Next-image delivery.
One publication snapshot supplies web and print; only the verified PDF/receipt
enter the serving image. Downloads support URL prefixes, keyboard activation
and JavaScript-disabled readers. Generated Next-image CI requires rc.8 or later.

All 29 CI jobs in `43688478658` pass. Local checks pass 802 Rust, 490 engine and
95 helper tests. All 264 previous PDF page captures and 30 TeX sources are
unchanged; all 48 Next-served PDF pages match the native layouts. Sixteen browser
captures cover both architectures, root/prefixed paths and desktop/mobile
readers. Representative layouts are visually reviewed. All 13 development-image
jobs in `43691586062` pass at the merge, including the published-image HTTP check.
The [contract](zellij-next-pdf-2026-11-14.md) and
[evidence](evidence/zellij-next-pdf-2026-11-14.json) retain the initial acceptance
cleanup failure and its test-only fix. Source rc.8 remains unreleased; public
rc.7 and production hosting are unchanged.

Next: prepare the rc.8 candidate with the technical/study editions and Next PDF
delivery. Extend public-release acceptance to exercise this path with the
downloaded CLI and published engine before calling that candidate ready. Then
continue remaining print customization and installation work.
Provider checks remain deferred; no zero-bug or 1.0-complete claim is made.

## Technical/study edition increment — 2026-11-14

PR #178 merges as `b57d71d`, matching verified `02d0c7b`, with shared
`book.edition` selection and `book-technical@0.1.0` / `book-study@0.1.0`.
All 27 CI jobs pass. Thirty PDFs/264 page captures pass; 192 previous page
captures and 24 TeX sources remain unchanged. The new layouts match across
runtimes; 250 new edition browser captures are retained and representative
native/Next samples are visually reviewed. Local checks pass 799 Rust,
490 engine and 95 helper tests. Native/Next share CSS; print reuses the existing
fonts/toolchain. Actual rc.7/rc.8 classic output has 89 byte-identical files, and
all three published template archives keep their bytes.
Source rc.8 is unreleased; public rc.7 remains unchanged. All 13 development-image
jobs in `43685610738` pass at the merge, including the published-image HTTP
check. [Contract and verification](zellij-book-editions-2026-11-14.md).
At that checkpoint, Next-image PDF delivery was next; the increment above
completes it. Remaining print/installation work and deferred provider checks stay
open; no zero-bug or 1.0 claim.

## Earlier release and implementation milestones

Refreshed 2026-11-13: **v0.2.0-rc.6 is published** from PR #155
(`668e8fa`), including composition/presets, the shared book model, optional
LuaLaTeX PDFs, configured preview/static delivery and book-classic 0.2.0.
All 23 source CI jobs passed. Source and mirror have 20 byte-identical assets;
the actual standalone rc.5-to-rc.6 upgrade passed. All eight public acceptance
jobs and all four public Homebrew install/upgrade/uninstall checks pass. See
[rc.6 release evidence](evidence/zellij-rc6-release-2026-11-13.json).
rc.5 retirement is complete after consumer replacement: two releases, 40 assets,
two remote tags and 26 obsolete image versions removed. Current images and
CodeSeal remain intact; fresh inventory and HTTP checks pass. See
[rc.6 retirement evidence](evidence/zellij-rc6-image-retirement-2026-11-13.json).
Earlier scoped retirement removed 213 obsolete image versions while preserving
current image graphs and CodeSeal; see
[retirement evidence](evidence/zellij-rc5-image-retirement-2026-11-12.json).
It supplements the [current status](zel-cli-status-2026-11-05.md), which retains
the feature history. Refresh CI and account state before relying on this snapshot.

Post-release source fix: PR #158 (`dd0f620`, tested at `bd0ae9b`) explicitly
selects/preflights Docker in generated container CI while preserving native
portable jobs. All 23 CI jobs and six consumer checks pass. The public rc.6
generator is unchanged; the source update awaits the next release. The desktop
header-resize failure is reproduced and resolved by PR #160 (`dece6c9`),
which also fixes drawer-link focus resets during header updates. No-retry stress
passes 252 targeted and 636 full-workload cases; all 23 CI jobs and all 13
development-image jobs pass. These header fixes also await the next candidate.
See [verification evidence](evidence/zellij-ci-runtime-selection-2026-11-13.json)
and [the focus investigation](zellij-header-resize-focus-2026-11-13.md).

PR #164 (`cc88bc0`, tested `36c7882`) subsequently resolves the rapid-focus
race observed during Scoop acceptance. Final stress passes 1,156 cases without
retries; all 27 CI jobs pass after one unchanged Engine rerun, and all 13
development-image jobs in `43543832220` pass. The test fixture
is checked against the unfixed engine and still fails all eight navigation
cases. An isolated WebKit overflow timeout and the first documentation-readiness
timeout remain unexplained, with their failures retained. See
[the resolution](zellij-rapid-focus-restoration-2026-11-13.md). These source
changes await the next candidate; rc.6 remains unchanged.

The subsequent [bounded timing investigation](zellij-browser-timing-investigation-2026-11-13.md)
passes 120 WebKit overflow repetitions and 40 full documentation annotation
checks without retries. Neither intermittent finding reproduced; both remain
open. Source `f70e942` adds failure-only browser state and retained CI JSON to
make a recurrence actionable. Final capture acceptance is recorded in that
investigation. Product runtime and rc.6 are unchanged. Resume shared equation
numbering/references and further book publishing; keep the findings visible
when assessing the next release.

Current source adds a shared registry for labelled book equations, chapter and
appendix numbers, stable anchors and forward/backward references in portable
HTML, adapted Next and PDF. The source-only guide documents the exact syntax
and boundaries; [the equation record](zellij-book-equations-2026-11-13.md) tracks
acceptance at `09fd2cc` in PR #167. All 27 jobs in `43557146014` pass, including
offline/native and prefixed Next browsers, all three PDF runtimes and native
installer lifecycles. The fixed URL-colon and TeX-boundary defects retain their
regressions and original evidence. This does not complete theorem semantics or
the remaining advanced publishing backlog. Public rc.6 is unchanged.

PR #169 subsequently implements shared theorem, lemma, proposition, corollary,
definition, example, remark and proof blocks, with one reading-entry counter,
stable labels and references shared by native HTML, adapted Next and PDF.
All 27 jobs in `43567230812` pass at `5dfaf59`; local verification passes 782
Rust and 490 engine tests. Eighteen PDFs/129 captures pass, with all 105 prior
captures unchanged. The authored-home PDF page break and inherited contents
header are fixed. Native-fragment keyboard acceptance now waits for navigation
readiness; original failures and a bounded comparison remain recorded in the
[statement contract](zellij-book-statements-2026-11-13.md) and
[evidence](evidence/zellij-book-statements-2026-11-13.json).
Bibliography/citations, index/glossary, multilingual print and richer book
editions remain incomplete. These additions await the next candidate; rc.6 and
the separate unresolved browser timing findings remain unchanged.

PR #171 implements numeric bibliography/citations from local CSL-JSON across
all three book outputs. All 27 jobs in `43578754363` pass at `d9e22cc`; 789 local
Rust tests and 490 engine tests pass. Twenty-one PDFs/156 page captures pass,
with all 129 prior layouts unchanged. Cross-platform offline browsers and
prefixed Next pass; 26 new browser captures are retained and representative
native/Next views are visually reviewed. The [contract](zellij-book-bibliography-2026-11-14.md)
and [evidence](evidence/zellij-book-bibliography-2026-11-14.json) record exact
checks and retained findings. The final documentation-only update clarifies
internal-link URL queries and passes strict/deep validation separately.
BibTeX import and arbitrary citation styles remain outside this increment;
index/glossary is next. Public rc.6 and production hosting remain unchanged.

PR #173 implements glossary/index catalogs and marked occurrences across
portable HTML, adapted Next and PDF. All 27 jobs in `43587957194` pass at
`1b9a24f`, including 24 PDFs/192 captures with all 156 prior layouts unchanged,
three-platform offline browsers, prefixed Next and native installer lifecycles.
Local verification passes 796 Rust and 490 engine tests, with 86 final native
docs tests. The [terms contract](zellij-book-terms-2026-11-14.md) and
[evidence](evidence/zellij-book-terms-2026-11-14.json) retain exact checks and limits.
The next delivery milestone is a new CLI candidate for the accumulated additions;
public rc.6 and production hosting remain unchanged by this source increment.

`zel create` / `zel new site`, `zel templates [show]`, three bundled starters,
local/release catalogs, exact versions, checksums, offline cache and receipts
were first available in rc.5 and remain included in rc.6. See [the template contract](../../cli/templates/README.md).
PR #147 (`2373c5e`) adds `zel presets` / `zel list presets` and `zel ns --preset`
(`-p`) for four offline section compositions, plus a media-accordion section and
composition node. This expands the source catalog to 25 section types. All 20
final-head CI checks pass; the merged tree matches tested `d8c6b7c`. All 356
showcase cases pass without retries and six light/dark captures were reviewed.
All 13 development-image jobs pass, publishing all four variants on both Linux architectures.
These additions are included in rc.6. See
[the implementation record](zellij-media-composition-2026-11-12.md) and
[verification evidence](evidence/zellij-media-composition-2026-11-12.json).
PR #149 (`72a8445`) adds a versioned book manifest, complete reading order,
metadata/cover, shared publication JSON and content revision, language/direction,
and Next adaptation. All 20 final-head jobs pass, including 756 Rust and 490
engine tests, cross-platform book browser checks and a real Next-image book.
All 13 development-image jobs in `43328363366` pass on the merged source.
See [book evidence](evidence/zellij-book-publication-2026-11-12.json).
PR #151 (`c609251`) adds optional `build --pdf`, `export pdf` / `pdf` and native
`pdf --check`. Web and PDF share a revision and publish atomically; standalone
export preserves the website. All 23 final-head CI jobs pass, with 762 local
Rust tests and actual Docker amd64/arm64 plus rootless Podman PDF acceptance.
The single unchanged Engine retry followed a legacy-bookmark viewport timeout;
that first failure remains recorded. All 24 final page captures match the eight
visually reviewed pages. See [PDF evidence](evidence/zellij-book-pdf-2026-11-12.json).
PR #153 (`71b97e4`) adds saved PDF enablement, A5/A4/Letter and 10/11/12pt
settings, preview/watch, static delivery/images and compatible CI generation.
All 23 final-head jobs in `43376564097` pass without reruns; 767 local Rust
tests pass. Nine real PDFs and 66 captures pass across three Linux runtimes.
See [configuration/delivery evidence](evidence/zellij-pdf-configuration-2026-11-12.json).
PR #155 versions book-classic at 0.2.0 with the shared manuscript and optional
PDF. Twelve source PDFs and 87 page captures pass across three configured
Linux runtimes; the seven-page starter was visually reviewed. The print adapter
remains English/LTR; advanced publishing semantics and other expansion work
remain incomplete. Older milestones retain their dated evidence.

The user subsequently requested new branding, composable sections, site/book
templates, PDF publishing and installation channels. These extend the earlier
contract and remain a separate [expansion backlog](zellij-product-expansion-2026-11-11.md).
The previous completion statement does not claim these new features are done.
Independent company/product branding is now implemented by PR #131
(`b4cc9ba`), with all 16 CI jobs passing on `7d7febbe`; see
[branding evidence](evidence/zellij-company-branding-2026-11-11.json). The four
active guides were updated. This increment and the hydration fix below shipped
in rc.4. The first template catalog shipped in rc.5. Bounded composer v1,
media-accordion, the first four composition presets, the book publication model
and optional PDF/LaTeX pipeline ship in rc.6. Further composition primitives
and advanced book publishing remain planned.
Homebrew and the owned Scoop bucket are live. Scoop installs verified rc.6 on
native Windows x64/ARM64, with four public lifecycle jobs passing. WinGet and
other package channels remain planned. See [Scoop evidence](evidence/zellij-scoop-distribution-2026-11-13.json).
The user's follow-up specifies opt-in build-time PDFs with a first-class LaTeX
backend, short Homebrew naming and removal of superseded pre-1.0 distributions.
See the expansion design and [release retention policy](zellij-release-retention-2026-11-11.md).
The first PDF execution path is implemented; richer print formats remain open.
Scoped retirement followed rc.4 publication
and consumer migration; see the retention record for the exact removal scope.

The user requested continuing until completion. The working target is the
[agreed command contract](zel-cli-contract-2026-10-18.md), including conservative
declarative importers. The original design explicitly declines computed source
configuration rather than executing another project's code. Full arbitrary
source-generator/plugin/theme parity is outside this release's documented
contract; unsupported cases remain disclosed rather than marked complete.

## Historical implemented surface and verification — rc.8

This table records the rc.8-era evidence and prerequisites. It is not the
current prerequisite list; consult the 26 November audit linked above.

At that checkpoint the parser, exhaustive dispatch and command reference had handlers for
every registered command family. Adding a parsed variant without dispatch fails
compilation. A handler's existence alone does not prove every real-provider case.

| Family | Current evidence | Outstanding gate or boundary |
| --- | --- | --- |
| Creation and authoring | Versioned templates, guarded creation and public/offline catalog acceptance; site/app/page/section wizard tests; full starter; all 25 section types and four composition presets in rc.6; configured layouts and aliases | Existing authored files are protected; page registration remains a documented printed entry. |
| Inspection and maintenance | Inspection JSON, doctor, version, completions, runtime discovery, native installer/self-upgrade, eject/features acceptance | JSON is available only on documented commands; dependencies are not installed automatically. |
| Build/check/fmt/watch/dev/serve/view | Portable native and hosted engine tests; direct-file browser acceptance; watch/reload and failure recovery | Hosted rendering requires the documented container/engine prerequisites. |
| Book publication and PDF (rc.8) | Shared publication snapshot, equations/statements/citations/glossary/index, direct LaTeX adapter, saved settings, atomic web/PDF builds, previews and static/Next delivery; 34 source PDFs/312 captures and 24 public PDFs/224 captures | English/LTR classic, technical and study editions in A5/A4/Letter; opt-in external Linux runtime; further print customization, multilingual print, BibTeX/custom styles and extended indexing remain open. |
| Static and Next images | Both Linux architectures, combined manifests, registry publication, fresh HTTP/browser checks | Images target Linux; the CLI itself ships on all six native OS/architecture targets. |
| Imports/migrate/ship | Six format fixtures through the real CLI and engine; source containment, assets and configured delivery tests | Supported source subsets are explicit; automatic full format/plugin parity is not implemented. |
| Deployment | Netlify, Cloudflare, Vercel, GitHub Pages, S3, Fly and Railway adapters and protocol tests | Live Fly/S3 acceptance pending; Vercel deferred by the user. |
| CI generation | GitHub/GitLab/CircleCI generator tests and installed-CLI delivery runs | Actual GitLab/CircleCI runner acceptance pending; provisioning/dispatch remain GitHub-specific. |
| Distribution | Published rc.8 assets; six native platforms and four engine variants on both Linux architectures; all ten public acceptance jobs pass; owned-channel lifecycle and actual old-to-new upgrades are tracked separately | WinGet and other package channels and live provider/external-runner acceptance remain deferred. |

Earlier importer milestone: Sphinx inclusion patterns, source `47b3293`, in
[PR #123](https://github.com/mylife-inc/Zellij/pull/123). All 720 local Rust
tests passed (five hosted cases run in CI), including 64 Sphinx CLI cases.
Clippy, formatting, all six real-CLI/engine conversion checks, and strict/deep
docs checks passed. Cross-platform run `42998033906` passed all 16 jobs. PR #123
merged as `872db136bd7cf10e3722b9c05d180881a7e4d799`; its tree matches the tested
head (`f465fe23f4950675e734bfcae35ba6b499af8417`). Post-merge CI `43002975098`
passed all 16 jobs and Base image `43002974973` passed all 13 jobs, without reruns.

The Fly/S3 acceptance harnesses are in
[PR #124](https://github.com/mylife-inc/Zellij/pull/124), head `5230d48`, with all
70 local helper tests and all 16 jobs in run `43003339641` passing. It merged as
`af98abc356a09f964bf249b0830a62ded01613ed` with the tested tree unchanged.
Both manual workflows are registered and active on GitHub. Duplicate merge-push
builds were skipped for these test/workflow/docs-only changes; no runtime code
changed. This preparation does not establish live provider success.

Active documentation was reconciled in `e3a78b4`: 14 guide/reference pages now
use the configured layout, current commands and accurate release boundaries.
Native scaffold examples, strict/deep checks (55 routes / 23 examples), and
streaming MDX renders with all 89 existing heading IDs on edited pages pass.
[PR #125](https://github.com/mylife-inc/Zellij/pull/125) passed all 16 jobs in
run `43005542302`, including built-site browser preservation. It merged as
`6f8abd337afde39bed8f3fd38a29f9deb61a0a34`, with tree
`e11d852fc1e593859f350dd94d195925c25799e6` matching the tested head exactly.
Duplicate merge-push builds were skipped for this documentation-only revision.
Historical audits were not rewritten. The newest published candidate was
refreshed after PR #125's merge was `v0.2.0-rc.2`; the rc.3 release below supersedes it.

## Historical rc.5 template and distribution milestone

PR #138 merged as `a92c2e9`, with the exact tree accepted by all 20 jobs in
`43180055105`. Local preflight passed 741 Rust tests (five hosted-only cases run
in CI), 461 engine tests, warnings-denied Clippy, formatting, typechecks and
schema consistency. Hosted acceptance includes three templates at desktop/mobile
sizes, 317 showcase checks and preservation of 46 original documentation routes,
282 heading IDs and 29 image files, alongside ten added routes.

Release `43185514003` passed all 29 jobs. Both release repositories contain the
same 20 assets; public template checks verify source/mirror downloads, embedded
content and cached offline reuse. Homebrew `e0e8c31` passed four native jobs in
`43187271603`. PR #139 (`7430844`) migrated the six saved delivery workflows,
which all passed build-only checks; the Next job's first container-discovery
timeout recovered on one unchanged-head retry. No live provider was deployed.
Both acceptance images, all 13 development-image jobs and two fresh-runner HTTP
checks passed. rc.4's two release entries, 32 assets and two remote tags were then
retired while preserving all rc.5 and CodeSeal assets and source/audit history.

Review fixed ancestor path case collisions (`c370987`), missing product-card text
(`6810aee`) and a stale standalone image default (`3a9f807`). The catalog now
detects silently dropped YAML fields; general strict authoring diagnostics still
need that protection. At that milestone, book-classic was a reading website, with PDF/LaTeX and the
composer still planned; rc.6 implements their first versions. See [rc.5 evidence](evidence/zellij-rc5-release-2026-11-12.json).

## Historical rc.4 release and distribution milestone

PR #135 merged as `6d116b2`, with the exact tree accepted by all 20 CI jobs in
run `43158764791`. Local release preflight passed 726 Rust and 461 engine tests,
typechecks, schema drift, formatting and Clippy. Public release run `43163531316`
passed all 29 jobs. The Homebrew tap at `mylife-inc/homebrew-tap` passed all four
jobs in `43164789683`, including actual public downloads and revision upgrades.

PR #136 (`ea9d61b`) migrated all six saved delivery workflows to rc.4 and verified
their build paths without publishing Netlify drafts or other provider sites.
Static/Next image publication and fresh-runner HTTP checks passed. The four
mutable development image aliases were refreshed before retiring older versions.
Nine older release entries, 113 assets and nine remote tags were removed while
preserving rc.4, CodeSeal and source/audit history. See
[release evidence](evidence/zellij-rc4-release-2026-11-11.json) and
[retention status](zellij-release-retention-2026-11-11.md).

At that milestone, the next implementation was the versioned template catalog
and native creation flow, subsequently released in rc.5. The wider product expansion remains incomplete; these successful
checks do not establish the absence of undiscovered bugs.

## Historical rc.3 release milestone

[PR #127](https://github.com/mylife-inc/Zellij/pull/127) merged as
`58be9b1ab992424576572ee8e2ba736f134f727c`, with tree
`52c2bdce26f4b3dbcc50b715be46d27a8b5ce56b` identical to tested head
`2b48747c15e813b26a98293a4474dbf8243bf281`. Run `43013070798` passed all 16
checks. The first run exposed a hardcoded rc.2 reference in the external-CI
replay fixture; `2b48747` makes it read the actual binary version. That original
failed/cancelled run remains recorded in preparation evidence.

The release helper passed 720 Rust tests, 453 engine tests, typechecks, schema
drift, formatting and warnings-denied Clippy before tagging. Release run
[`43018433622`](https://github.com/mylife-inc/Zellij/actions/runs/43018433622)
passed all 29 jobs on its first attempt. Both public release repositories have
matching sets of 15 assets. All six public native installs and all four engine
variants on native Linux AMD64/ARM64 passed. Stable installer updates and
production documentation deployment were skipped. The updated docs built.

No remaining live provider or external-runner tests were run for this release.
The six frozen delivery workflows retain their previous verified rc.2 pins;
retarget them when live delivery acceptance resumes.

## Historical execution order — rc.6 checkpoint

Strict section-field diagnostics, recovered section headings and corrected native
starter feature text merged in PR #141 (`3008a16`), with all 20 final-head checks
passing. See [evidence](evidence/zellij-section-field-diagnostics-2026-11-12.json).
The historical rc.5 artifact remains unchanged. Bounded composer v1 merged in PR #143
(`ba5f0ad`), with stack/grid/split layouts and gradient reveal. All 20 final-head
checks, 335 showcase browser cases and 13 development-image jobs passed; six
light/dark desktop/phone captures were reviewed. See [composer evidence](evidence/zellij-compose-2026-11-12.json). Media-accordion and four composition presets subsequently merged in PR #147
(`2373c5e`), with all 20 CI and 13 development-image jobs passing; see
[media evidence](evidence/zellij-media-composition-2026-11-12.json).
The [book publication model](zellij-book-publication-2026-11-12.md) merged in
PR #149 (`72a8445`), with all 20 final-head jobs passing on the identical tree.
Optional PDF/LaTeX and configuration/preview/static delivery subsequently merged
in PRs #151 and #153. PR #155 versions the book starter around the shared
publication model and optional print settings, and publishes rc.6. Public
acceptance and Homebrew migration pass. PR #156 (`8eb117a`) merges docs and
consumer pins after all 23 CI and six delivery build jobs pass. Replacement
image checks and scoped rc.5 retirement are complete. Generated hosted/container
CI selection was fixed by PR #158 (`dd0f620`),
with all source and generated-consumer checks passing. PR #160 (`dece6c9`)
resolved the two reproduced header-focus defects. A new rapid-resize assertion
failed once in source run `43531633137` and passed on retry; that separate finding
remained open at that checkpoint. PR #164 subsequently resolves the reproduced
rapid-resize race; the later bounded investigation leaves two different timing
findings unexplained, as recorded above.

The owned Scoop bucket now publishes rc.6 with deliberate ownership protection;
all four public lifecycle combinations pass. PR #162 (`fd5f07a`, matching tested
`7788140`) adds explicit Scoop
upgrade guidance and release gating; all 27 CI jobs pass with the recorded
header assertion retry. Advanced print semantics, technical/study
editions and the remaining installation channels follow. The [expansion design](zellij-product-expansion-2026-11-11.md)
tracks these separate feature milestones.

The original implementation/release/docs contract is complete. The user deferred
the following external verification phase until the end; account setup is not
required now.

1. Use the merged Fly workflow with
   an eligible temporary trial organization, run static/Next live acceptance,
   inspect the evidence and confirm app cleanup. The lifecycle harness is
   locally tested; no live account success is claimed.
2. Run the merged S3 acceptance workflow in an
   explicitly authorized test account. Ten lifecycle tests pass locally; live
   portable/hosted first and replacement uploads remain unverified. Confirm
   account eligibility/cost constraints before provisioning, and verify cleanup.
3. Run the actual generated GitLab and CircleCI workflows in temporary projects
   on eligible accounts/runners, including event gates and native image/manifest
   artifact handling, then remove the test resources. Four build-only fixture
   directories are prepared; their generation is not live runner acceptance.
4. Reconcile any failures and repeat only the affected checks. Refresh the
   completion record, docs and current-source package/image acceptance.

Browser automation currently fails during initialization because a Codex writable
root traverses the `~/.codex` symlink. No provider signup occurred in the retry.
Account-dependent acceptance therefore needs working browser access or the
user's account-side setup when that deferred phase starts. No account setup is
needed for the current release. See [the external runbook](zel-external-acceptance-2026-11-10.md).

## Explicitly open or deferred scope

- **Vercel live acceptance:** user-deferred after trial signup required payment.
  Preserve that decision; do not resume account setup without direction.
- **Import fidelity:** VitePress rewrites/locales/exclusions and custom Vue;
  Jekyll posts/dated collections/globs/theme-specific navigation; Hugo menus,
  split config/modules/locales/cascades; Sphinx numbering/MyST/domains/extensions
  and broader reStructuredText remain outside current supported subsets.
  These limits are disclosed, not counted as implemented parity. Broader
  source-generator parity would require a separate scope decision.
- **Full documentation hosting:** Netlify's inserted-comment hydration problem
  has a source fix in PR #129 (`360cb40`), with all 16 CI jobs passing and all
  55 routes tolerating the controlled mutation. See the
  [hydration report](zellij-netlify-hydration-2026-11-02.md). The fix shipped in rc.4 and remains included in rc.5. Live verification
  still blocks production migration. Small CLI deployment-fixture success does
  not close it. Preserve the old production site and domain.
  **Resolved by the later production rollout:** PR #217 (`508c849`) and
  deployment run `44689951271` publish and verify the rc.14 guides on the
  production domain. The paragraph above records the earlier gate, not a
  current blocker; see the [release evidence](evidence/zellij-rc14-release-2026-11-19.json).
- **Zero bugs:** passing regression and acceptance gates is evidence of tested
  behavior, not proof that no undiscovered defect exists.
