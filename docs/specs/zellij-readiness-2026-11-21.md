# Zellij readiness — 21 November 2026

Updated 6 December: the owner expands required pre-1.0 scope. Follow the
[ordered roadmap](zellij-pre-1.0-roadmap-2026-12-06.md): browser reliability,
bibliography/styles/fonts, imports/plugins, Kie refinement, a joint Markdown/MDX
section-syntax discussion, theme refinement and sidebar appearances. These are
planned requirements ahead of stable 1.0; the earlier table describes the
implemented contract and does not mark this new scope complete.

Later 6 December: [native BibTeX catalogs](zellij-bibtex-input-2026-12-06.md)
merge through PR #298 as `39e8f46`, matching qualified `27f43ce`. All 38 executable
CI jobs and nine cached-PDF jobs pass. Its retained navigation retry leads to a
[separate focus correction](zellij-overflow-retarget-2026-12-06.md): PR #299 merges
as `d9801b1`, matching `4d3200b`, with all 38 executable jobs and 562 browser cases
passing without retries. New malformed-date regressions, upstream compatibility,
optimized builds and the actual Mac Intel archive pass. Local book/Quickstart
docs distinguish this development input from published rc.28. [Custom CSL styles](zellij-custom-csl-2026-12-06.md) subsequently qualify and merge
through PR #301 on 7 December; the retained browser fixture retry leads to PR #302,
qualified with 564 expected browser outcomes and zero retries. The separate
[font-shape follow-up](zellij-pdf-font-shapes-2026-12-07.md) retains the later
formatting findings and corrections. [Expanded fonts](zellij-font-feasibility-2026-12-07.md) pass local
feasibility but remain the next required implementation. The broader book
phase is not complete. No new release or production deployment occurs.

7 December follow-up: [PDF font fidelity](zellij-pdf-font-shapes-2026-12-07.md)
qualifies and merges through PR #303 as `29df91c`, matching `7f93701`.
All 38 executable source jobs, nine PDF jobs and 564 browser cases pass without
retries. Individual/summary substitution warnings fail before publication and
light-weight CSL requests remain explicit. The expanded-font prototypes are still
not CLI integration; broader font delivery is the next implementation step.

Earlier 6 December: browser recovery subsequently lands through [PR #296](https://github.com/mylife-inc/Zellij/pull/296)
as `a471e34`, matching qualified `0e399a8`. All 38 executable source CI jobs and
560 browser cases pass without retries; all six native packages and installer
lifecycles pass. Original audit/stale-bundle failures remain recorded with their
corrections. See the [recovery record](zellij-browser-recovery-2026-12-06.md).
Historical native/hydration causes remain unproven, and rc.28 is unchanged.
At that point the [citation/font work](zellij-citation-font-plan-2026-12-06.md)
was a preparatory native prototype; the later update above records the integrated
BibTeX portion without marking custom styles or expanded fonts complete.

Earlier 1 December: [rc.28 generated delivery](zellij-rc28-delivery-acceptance-2026-12-01.md)
is complete. PR #294 merges as `61be5ea`, matching qualified `80ba450`; all six
verification workflows, 38 executable source CI jobs and 556 browser cases pass
without retries. Both image publications and independent fresh pulls pass;
anonymous digests match. Compressed layers are 7,290,389 bytes for static and
79,431,294 bytes for Next.js. Retained rc.26 baselines are unchanged. Deferred
provider workflows remain on rc.19; no provider deployment or new CLI release
occurs. Historical findings and next-candidate publisher acceptance stay open.

Earlier 30 November: [live draft recovery](zellij-release-draft-recovery-2026-11-30.md)
passes both actual publication token types and all five fresh-process phases.
Both drafts are removed; independent checks preserve 972 assets, 24 releases and
35 tags. Three hosted jobs and all 42 guard/publisher tests pass. Complete tagged
promotion/public acceptance remain for the next candidate. Rc.28 stays current.

Earlier 30 November: [release resumption](zellij-release-resumption-2026-11-30.md)
is qualified and merged through [PR #291](https://github.com/mylife-inc/Zellij/pull/291)
as `54c11d5`, matching source `1fe44b8`. All 38 executable CI jobs and 556 browser
cases pass without retries. Local recovery tests and read-only verification of
both rc.28 inventories pass. The macOS fixture investigation preserves its
original failure and passing bounded comparison without claiming a root cause.
The next tagged candidate will exercise the new publisher; rc.28 stays current.

Earlier 30 November: rc.28 delivery is complete. Both repositories contain
58 matching assets, all 18 independent public acceptance jobs pass, both owned
channels are updated and all eight actual rc.26-to-rc.28 upgrades pass. Local
cold/offline rich operations pass with an empty PATH. Guide PR #289 (`5f18977`)
and production `46450402968` are verified; twelve live guides pass, with one
ordinary Netlify JavaScript challenge recorded separately from application
errors. Original runner/upload interruptions and the Homebrew capacity retry
remain retained. See the [release record](zellij-rc28-release-2026-11-30.md).


Earlier 30 November: rc.28 final source qualification passes all 38 executable
CI jobs, nine cached-PDF jobs and 556 browser cases without retries. PR #288
merges as `25d649e`, matching the qualified tree. The immutable tag is created
and release `46432779975` is running. Publication, owned channels, local
installation and live guide acceptance remain pending; rc.26 stays the current
installation recommendation until those gates pass.


**30 November follow-up:** rc.27 was blocked before native publication by a
Windows asset-lock recovery defect during tagged acceptance. Its tag remains
immutable. Rc.28 prepares the correction and a real Windows handle regression;
rc.26 is still the published candidate. See the
[rc.28 record](zellij-rc28-release-2026-11-30.md).

**30 November preparation:** rc.27 packages the watch-layout correction and
adds its six real CLI scenarios to installed-archive/public acceptance.
Rc.26 remains published until the new release is verified. See the
[rc.27 release record](zellij-rc27-release-2026-11-30.md).

Updated 29 November: a [flat-folder watch layout defect](zellij-watch-layout-2026-11-29.md)
is reproduced in rc.26 and corrected in source `1c083bb`. A running preview or
validator now rejects introduction of a versioned layout instead of silently
switching to `content/`. PR #285 merges as `c577075`; all 37 hosted CI jobs pass
on attempt 1, including the new scenarios on Linux/macOS/Windows. All 865 local
workspace tests and four additional cached rich checks pass. Production docs
run `46369110436` passes; both live guides show the workaround and source-fix
distinction. Published rc.26 requires the documented stop/restart workaround
until a later candidate includes the correction.

Updated 29 November: [scoped rc.21 cleanup](zellij-rc21-retirement-2026-11-29.md)
is complete. PR #283 (`3b79802`) preserves the qualified source tree; all 37 CI
jobs and hosted preflight pass. Exactly 62 obsolete installation assets and 14
exclusive base-image versions are removed. Both release records/tags and the 30
original PDF/template/checksum assets remain, with archival notices linking rc.26.
Independent hosted preservation, fresh archival/current native downloads,
removed-URL checks and current static/Next image pulls pass. No provider or
catalog verification, new CLI release or production deployment is included.

Updated 28 November: [rc.26 generated delivery acceptance](zellij-rc26-delivery-acceptance-2026-11-28.md)
is complete. PR #281 (`46b4f90`) passes all six generated workflows and 37 source
CI jobs. Both image publications and independent fresh pulls pass; anonymous
digests match, with compressed static/Next sizes of 7,290,396 / 79,232,744 bytes.
The current summary below now reflects rc.26 installation and published guides.
The [retention dependency review](zellij-retention-dependencies-2026-11-28.md)
identifies rc.21 for later scoped cleanup, with PDF preservation still to settle.
No provider deployment or deletion occurred.

Updated 28 November: [the full historical hydration replay](zellij-hydration-sequence-2026-11-28.md)
passes 48 integration cases plus six ordinary preservation checks, with the
original source, assertions and deadlines. The additional review of 110 docs
workflows and 18 source CI workflows finds no new hydration recurrence in scope.
Artifacts and source hashes are retained. This does not establish a fix; the
hydration finding remains open. Further identical repetition needs a new
hypothesis or recurrence. Rc.26 and published guides remain unchanged.

Updated 28 November: **v0.2.0-rc.26** is published and independently verified.
All 37 source CI and nine PDF jobs pass. GitHub interrupts six tagged verification
jobs after publication; independent acceptance `46218983489` passes all 18 jobs
against the same immutable tag. The original failed run is retained. Both
repositories contain 58 matching assets; public Mac and local default-home
cold/offline checks pass. Owned channel recipes are published; all eight actual rc.25-to-rc.26
upgrades pass. Guides from PR #278 (`699978b`) are published by `46220955686`;
ten live Quickstart/CLI pages verify the expected instructions and hydration
without captured browser errors. Release notes link to that exact guide revision;
all assets and release tags remain unchanged. See the
[rc.26 release record](zellij-rc26-release-2026-11-28.md). Historical rendering and
hydration investigations remain open; provider/catalog checks and retirement
remain separate.

Updated 28 November: [rc.26 source preparation](zellij-rc26-release-2026-11-28.md)
packages the header mitigation. A later main Windows job exposes an
[image-assertion navigation race](zellij-dev-reload-assertions-2026-11-28.md), now
corrected without changing expected results or deadlines. Fresh native and
release acceptance are required; rc.25 remains the public installation target.

Updated 28 November: [compiled header qualification](zellij-browser-scheduling-2026-11-28.md#compiled-candidate-qualification)
supports source mitigation `af1ecfa`: keep the frosted header, but do not animate
its backdrop filter. The compiled candidate passes all 96 restricted-CPU cases;
the controls pass 95 and reproduce one stale-menu failure. Local navigation and
both rich offline browsers pass. The wider comparison retains five new failures
across 448 cases (25 scheduling failures in total). Historical resize/root-cause
closure and the separate hydration finding remain open; rc.25 is unchanged.
Check normal PR/main CI before packaging the mitigation in a later candidate.

Updated 28 November: [native thread profiling](zellij-browser-scheduling-2026-11-28.md#native-thread-profiles)
locates compositor CPU work during five additional resize failures, including an
LLVM optimization stack attributed to the failing page. The three comparisons
pass 187 of 192 cases without retries; 20 scheduling failures are now retained.
Softpipe and trace recording without screenshots each pass their bounded arm
while default controls fail. Neither is an established product correction.
The next task is to reduce the rendered content/compiler/capture interaction;
both historical findings remain open and rc.25 stays current.

Updated 28 November: the [CPU scheduling comparison](zellij-browser-scheduling-2026-11-28.md)
reproduces six stale-menu resize failures on the current engine under restricted
CPU affinity. DOM/timers remain responsive while frame samples are absent or
sparse. The original artifacts are retained; no native root cause or product
correction is established. All 36 hydration checks pass without reproducing that
separate timeout. The later reduction also passes its unchanged control, so it
cannot select a trigger. Two native-capture follow-ups add nine failures (15 retained in total), and the
corrected renderer capture shows continuing native CPU use. Thread profiles and
page/process attribution remain needed. Both historical findings remain open;
rc.25 stays current.

Updated 27 November: **v0.2.0-rc.25** is published. Source `988e321` passes all
37 source CI, nine PDF and 55 release jobs. The downloaded renderer passes all
eight controlled offline focus cases that fail on rc.24; the historical frame
stall and hydration timeout remain open. Both repositories contain 58 matching
assets and independent public Mac checks pass. Owned channel recipes are published;
all eight actual rc.24-to-rc.25 upgrades and local default-home cold/offline checks
pass. Guides from PR #272 (`665cc43`) are published by `46103727723`; ten live
Quickstart/CLI pages verify the expected instructions and hydration without
captured browser errors. See
[the rc.25 release record](zellij-rc25-release-2026-11-27.md) for delivery status.
The dated rc.24 checkpoints below remain their original verification evidence.

Updated 27 November: the [six generated delivery workflows](zellij-rc24-delivery-acceptance-2026-11-26.md)
now exercise the published rc.24 CLI and engine. All six PR verification jobs,
37 source CI jobs, both manual image publications and fresh registry pulls pass.
Anonymous manifest reads match the pulled digests. Deferred provider workflows
retain rc.19; no provider deployment, native release or retirement occurred.

Updated 26 November: the published and installed candidate is **v0.2.0-rc.24**,
source `2c3b7da`. All 55 release jobs pass on their first attempt, including six
public native installations, six complete cached-PDF checks against both
repositories and both Next-image PDF architectures. Both repositories contain
58 matching assets. Independent public Mac checks and installed cold/offline
operations with the default resource home and empty PATH pass. Homebrew and
Scoop publish the exact verified recipes; all eight actual rc.21-to-rc.24 upgrades pass. Five new website-template identities are preserved in the ledger.
The revised guides are published from PR #263 (`c583efb`), with all 37 PR CI
jobs passing and automatic production run `45806880663` successful. Preservation
covers all 61 routes; ten live guides pass HTTP/hydration checks with no captured
browser errors. See [the rc.24
release record](zellij-rc24-release-2026-11-26.md).

Earlier implementation checkpoint: [cached Next development](zellij-cached-development-2026-11-25.md)
and the [PDF mitigation](zellij-pdf-wasm-lifetime-2026-11-25.md) passed all
37 source CI and nine PDF jobs for rc.23. Its tagged release then caught a
[development acceptance race and Windows file lock](zellij-development-acceptance-2026-11-25.md).
The corrected commit-boundary fixture and bounded Windows replacement retries
are being qualified for rc.24;
no rc.22 or rc.23 CLI release was promoted.

Updated 25 November: the published candidate is **v0.2.0-rc.21**, source
`cd7608e`. All 55 release jobs pass on their first attempt, including six native
public installations, six cached-PDF checks against both repositories and both
Linux image architectures. Both repositories contain 46 matching assets.
Independent public Mac checks, installed default-home cold/offline builds and
all eight actual rc.20-to-rc.21 Homebrew/Scoop upgrades pass.

`zel pdf` now uses the cached compiler by default. `bp` builds web plus PDF,
`bs` builds HTTP static output, `vw` previews with watching, and `lint` performs
deep strict validation. Updated book templates have new immutable versions.
The revised guides pass local production build and 61-route browser preservation;
PR #259 merged as `0d7e3a1`; production publication `45720791311`,
post-merge CI `45720791571` and images `45720791454` all pass. Eight public
guide pages were checked successfully. See the
[rc.21 release record](zellij-rc21-release-2026-11-25.md) and
[publication evidence](evidence/zellij-rc21-release-2026-11-25.json).
Historical browser timing findings and the exact earlier Mac deadline failure
remain unproven; the controlled response-body timeout defect is fixed in
`08a0b28`. This is not a stable-1.0 or zero-bug claim.

Earlier 25 November checkpoint: the published candidate was **v0.2.0-rc.20**, source
`65249fa`. All 55 release jobs pass, including six native public installations
and six cached-PDF jobs checking both release repositories. Both repositories
offer 46 matching assets. Independent public Mac checks and installed cold/offline
builds using the default resource home pass. Use `--pdf-backend cached` to make
PDFs without installed Docker, Node, Python or TeX; `container` remains the
default. All eight actual rc.19-to-rc.20 Homebrew/Scoop upgrades pass.
See the [rc.20 release record](zellij-rc20-cached-pdf-2026-11-24.md) and
[publication evidence](evidence/zellij-rc20-release-2026-11-25.json).
The first Windows qualification attempt had an original-source download timeout;
its targeted retry passed unchanged. This is not a zero-bug or stable-1.0 claim.

Previous 22 November checkpoint: the published candidate was **v0.2.0-rc.19**, source
`3d3b426`. All 37 required source jobs, 40 release jobs and eight actual
Homebrew/Scoop rc.18-to-rc.19 upgrades pass. Both public repositories have 42
matching assets; independent public Mac checks and the installed empty-PATH
source-cache checks pass. The final guides are published and nine live pages
are verified. See the [release evidence](evidence/zellij-rc19-release-2026-11-22.json).
The separate main CI has 36 passes and the retained historical documentation
timeout recurrence; this checkpoint does not declare stable 1.0 or zero bugs.

This is the current checkpoint for older completion and expansion records.
Their rc.6–rc.17 statements are dated history, including prior pending print,
composer, documentation and cached-renderer milestones. They must not be read
as today's backlog. The [validation](zellij-cached-static-validation-2026-11-21.md)
and [HTTP export](zellij-cached-http-export-2026-11-21.md) cache migrations now ship.

| Area | Current state | Remaining boundary or task |
| --- | --- | --- |
| Documented CLI command families | Implemented; the [26 November source/help/test audit](zellij-cli-completion-audit-2026-11-26.md) reconciles handlers, options, aliases and verification. | Provider-specific live behavior and external runners require separate acceptance. The audit does not prove every option combination or zero bugs. |
| Rich websites and development | File/HTTP static build, check, watch and view share the verified renderer cache. Static deployment builds and optional import validation reuse it. Rc.24 adds cached `zel dev`, reusing private Node and matching sources; cold/offline acceptance passes on six targets. These operations need no separately installed Docker, Node/npm or Python. | Custom Next apps, explicit image extraction and container image operations retain their documented prerequisites. Development has its own optional dependency download. PDF remains opt-in and uses the separate cached compiler by default. |
| Documentation and publishing | Rc.28 guides retain book/website-template Quickstarts and document watch-layout guards, Windows lock recovery and session cleanup. The qualified build preserves 61 routes, 282 original heading IDs, 82 compatibility mappings and 29 original images. | PR #289 (`5f18977`) passes production `46450402968` and twelve live guide checks. Netlify connection challenges are recorded and allowed to finish through ordinary browser JavaScript. Keep prerequisites/version pins current; historical timing findings remain unresolved. |
| Branding, menus and themes | Separate company/product branding, centered navigation, full-width desktop panels, mobile drilldown, responsive theme colors and the Kie theme are implemented. | Kie is an inspected design interpretation; blocked live reference access did not establish a 100% pixel-identical clone. |
| Composer and templates | Responsive nested layouts, supported media/semantic/interactive nodes, bounded scroll effects, eight inline built-in section types, nine editable presets and nine website/book starters are implemented. | Five website starters ship new immutable versions in rc.24 with cached-development instructions; previous template archive bytes remain unchanged. The composer is bounded; arbitrary executable components, arbitrary section embedding and unrestricted animation timelines are not promised. |
| Books and PDF | Shared publication model, technical/study editions, references, citations, glossary/index, print styling and supported Latin/Arabic print are implemented. Rc.20 adds a verified optional compiler under `ZELLIJ_HOME/cache/pdf`, reusing private Node. Public acceptance verifies complete matching sources and offline PDF/rich builds on six targets. | Rc.21 selects cached PDF by default, updates generated CI and publishes new book-template versions. Explicit container selection remains available. BibTeX is merged after rc.28; custom CSL is also qualified and merged through PR #301. Expanded font delivery and broader format fidelity are required pre-1.0 work, with the documented input boundaries. |
| Installation | Public rc.28 packages pass independent acceptance on all six native targets after scoped recovery of release infrastructure failures. Independent Mac and local default-home cold/offline checks pass. Owned Homebrew/Scoop recipes are exact release attachments; all eight actual rc.26-to-rc.28 upgrades pass. The Homebrew Apple Silicon job succeeds after an unassigned-runner capacity retry. | Ownership protection and native WinGet manifests remain included; Microsoft catalog approval stays separate. |
| Release publication | Rc.28 retains its original interruptions and verified recovery. Implementation `47939b7` ([PR #291](https://github.com/mylife-inc/Zellij/pull/291)) verifies complete inventories, resumes missing files and preserves asset IDs and release metadata. WinGet archive inputs are reproducible; local recovery tests and read-only checks of both rc.28 releases pass. Merge `54c11d5` matches qualified `1fe44b8`, with all 38 executable CI jobs passing. | Live draft recovery now passes on both destinations with the actual token types; owned drafts are removed and all protected inventories are unchanged. Complete tagged promotion and public acceptance remain for the next candidate. Incomplete placeholders and conflicting bytes require investigation; they are never silently deleted. |
| Retention | The [29 November cleanup](zellij-rc21-retirement-2026-11-29.md) removes 62 obsolete rc.21 installation assets and 14 exclusive base-image versions. Both archival releases/tags and original PDF/template/checksum assets survive. Independent inventory, all 30 retained public downloads, 66 removed-URL checks, current native downloads and current image pulls pass. Earlier rc.16–rc.18 retirement remains recorded separately. | Preserve current, compatibility/catalog/upgrade/provider inputs, PDF archives, failure tags and unreferenced history. No further distribution is approved by this spent plan; any later cleanup requires a fresh dependency review. |
| Live providers and generated runners | Adapters and build/protocol harnesses exist. The six generated GitHub workflows pass with rc.28, including static/Next image publication and fresh pulls. PR #294 merges as `61be5ea` after 38 source CI jobs pass. Anonymous manifest digests match both pulled images; compressed layers are 7.29 MB / 79.43 MB. Earlier live Netlify, Cloudflare, GitHub Pages and Railway checks have their recorded evidence. | Fly, S3 and actual GitLab/CircleCI runner acceptance stay at the end by user instruction. Vercel remains explicitly deferred after payment was required. Deferred provider workflows still consume rc.19; retain those inputs. |

The cached-renderer current-page defect found during rc.18 is corrected
in `e3bc39a`: prefixed routes now match sidebar items in both rich modes, with
SSR and hydrated regression coverage. See the HTTP migration record.

A separate desktop overflow focus defect is corrected in source `f80596b`:
delayed menu restoration now respects a newer focus or pointer choice. The
regression fails on the old engine and passes locally in Chromium/WebKit.
All 37 required source CI jobs and documentation validation pass. The final
full browser run passes 552 cases without failures or retries (169 conditional
skips). PR #229 is merged; production documentation and main images are updated. The correction now ships in the rc.17 renderer and matching images. See the [implementation record](zellij-overflow-focus-2026-11-21.md).

A second overflow focus race is corrected in source `f3ac599`: an older queued
callback no longer consumes a newer request before its menu commits. Natural
showcase failures occurred with and without instrumentation. The controlled
regression fails in all eight Chromium/WebKit cases before the correction and
passes all eight afterward without retries. Local types and 556 engine tests
pass. See the [27 November focus record](zellij-overflow-focus-commit-2026-11-27.md).
This source correction needs packaging in a later candidate; rc.24 is unchanged.

Delivery update, 27 November: this correction now ships in rc.25. The public
downloaded-renderer regression passes all eight cases in Chromium/WebKit, and all
55 release jobs pass. See the rc.25 record above; the historical timing findings
remain separate.

Two historical browser timing findings remain unexplained: WebKit navigation
overflow after resize and a documentation hydration-readiness timeout.
Bounded repetitions passed, and failure diagnostics were added; passing later
runs alone does not establish a root cause or resolve them. See the
[investigation](zellij-browser-timing-investigation-2026-11-13.md). Investigate
new recurrences using retained evidence rather than silently erasing these
findings or repeatedly running unrelated suites. The [20 November follow-up](evidence/zellij-browser-timing-followup-2026-11-20.json)
reviewed failed/retried CI attempts without identifying new evidence for either
finding. On 22 November, main CI `45007103274` reproduced the documentation
timeout. The retained capture has no browser errors and cannot distinguish
unresponsive evaluation from stalled scheduling. Diagnostic follow-up `bfb450b`
now retains immediate state independently of page timers and timestamps requests.
Its regressions pass; the original timing finding remains unresolved.
The [27 November review](zellij-browser-timing-review-2026-11-27.md) also finds
two resize recurrences on 22–23 November UTC that passed on retry. Their saved
traces distinguish delayed/stalled frames from an unresponsive JavaScript
context, but do not establish the cause. Counts of successful jobs must retain
these flaky first attempts; neither finding is closed.
CI now retains structured Playwright outcomes and exposes retries and runner
errors in its summary (`d63f491` / `6264495`, qualified by `46065076326`).
The new 120 isolated and 500 full-group trials all pass without reproducing the
stall. They provide no root-cause fix; both findings remain open.

Released rc.19 retains registry/file ownership detection before self-upgrade,
verified x64/ARM64 portable manifests and native install/upgrade/uninstall
acceptance. The last recorded rc.15 Microsoft catalog checkpoint awaits moderator
approval. See the
[distribution contract](zel-winget-distribution-2026-11-20.md) for validation,
retention and external acceptance boundaries. The native upgrade fixture uses
real rc.14 archives; retain them until that dependency is deliberately migrated.

The versioned editable wrapper/engine source package for default `eject` and
`new app` is published and verified in rc.19.
The optional cached LuaHBTeX package first shipped in rc.20; cached Next
development now ships in rc.24. The isolated PDF process also retains the
scoped Wasm code-GC mitigation described in its dated qualification record.
The [22 November PDF feasibility work](zellij-cached-pdf-feasibility-2026-11-22.md)
adds an offline Wasm probe and fixes a Colima generated-input share defect in
source (`0619869`). Sixteen local manuscripts pass, and the initial six-platform
probe verifies 96 cases and 145 native/Wasm page comparisons. Ten regressions
cover the hardened prototype (`43b8c12`); PR #242 records its current checks.
That initial probe did not change the released PDF prerequisite. Subsequent qualification
includes strict process supervision, complete cache validation, original source
and notice packages, and 120 manuscripts across six native targets (PR #252).
The [24 November CLI integration](zellij-cached-pdf-cli-2026-11-24.md) connects
the opt-in cached backend and private Node to installed commands. Its synthetic
release-profile acceptance does not authorize distribution; the
[scoped licensing decision](zellij-pdf-distribution-decision-2026-11-24.md) is approved
and applied to the isolated adapter. PR #254 (`67a411e`) completes the reviewed
component/relink evidence and paired runtime/source packaging; its eight PDF
jobs and 37 regular jobs pass. PR #255 (`65249fa`) adds real-renderer integration
and complete source-download acceptance on all six platforms. Rc.20 publishes
the reviewed runtime/source pair; all six public cached-PDF jobs check both
repositories successfully. Container stays the default in rc.20.
The [source-backed roadmap](zellij-cached-toolchains-2026-11-21.md) records their
scope and acceptance requirements. Priorities 1–2 (static validation and HTTP
export/deployment builds) are complete in rc.18; priority 3 (editable sources)
is complete in rc.19; priority 4 (optional cached PDF) ships in rc.20, and its
default transition ships with shortcuts and new book templates in rc.21. Images still need a builder;
explicit custom-image extraction must preserve its selected-image behavior.
Investigate any original timing recurrence using retained diagnostics. Catalog
review and deferred external acceptance remain separate from this work.
A supported command may be implementation-complete while one of these acceptance
or distribution tasks remains open.
