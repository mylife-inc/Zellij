# Rc.26 header rendering release — 28 November 2026

Status: rc.26 is published and installed locally. Source qualification,
independent public Mac verification and all 18 cross-platform public acceptance
jobs pass. Both owned channels are updated and all eight actual upgrades pass.
The revised guides are published; ten live Quickstart/CLI pages pass verification.
The original tagged workflow's GitHub interruption remains recorded below.

## Qualified source

[PR #277](https://github.com/mylife-inc/Zellij/pull/277) merges as `9a4c47e`,
tree-identical to qualified `46ebb84` (`a179220` tree). Source CI `46212296471`
passes all 37 executable jobs; cached PDF `46212296461` passes all nine, both
on attempt 1. The browser artifact contains 556 expected results, 173 conditional
skips, zero flaky/unexpected results, zero retries and zero runner errors.
Windows x64 job `141188892918` passes the previously failing image reload check.

The fresh pre-tag audit reports no production or development advisories. The
ordinary release helper passes typechecking, schema drift, formatting, Clippy,
556 engine tests and 863 Rust tests before tagging `9a4c47e`. Redundant main CI
`46215018643` is cancelled only after verifying tree equality and absence of
observed failures; it is not a passing run. All 13 main-image jobs in
`46215018671` pass independently. Source/run identities are retained in the
[release evidence](evidence/zellij-rc26-release-2026-11-28.json).

## Scope

This candidate packages PR #276's header filter interpolation mitigation
(`af1ecfa`, merged as `36856f5`). It preserves the frosted endpoints and remaining
header transitions. The [rendering investigation](zellij-browser-scheduling-2026-11-28.md#compiler-and-header-filter-comparison)
retains failing controls and 96 passing compiled candidate cases / 480 cycles,
with original deadlines and zero retries. This is bounded evidence, not closure
of every historical rendering delay. The separate hydration finding stays open.

The [development image assertion correction](zellij-dev-reload-assertions-2026-11-28.md)
addresses the later Windows x64 failure on merged main. The original PR passed
37 CI jobs, but that did not supersede this later failure. The candidate's fresh
native acceptance passes with navigation-aware assertions and unchanged deadlines.

The Rust workspace and standalone Docker recipe advance to `0.2.0-rc.26`.
There is no command, schema, template identity or PDF licensing change. Published
installation guides advance to rc.26 after verification. Provider/catalog checks
and distribution retirement remain separate; no old versions are removed here.

## Published artifacts and verification

Both repositories contain 58 matching assets, including the native installers,
rich renderer, development runtime and PDF runtime with its corresponding source.
The tag remains `v0.2.0-rc.26` at `9a4c47e`; no asset is replaced for verification.

Tagged [release run 46215272560](https://github.com/mylife-inc/Zellij/actions/runs/46215272560)
passes 49 jobs, then GitHub cancels all six public native installer jobs together
at 03:02:38 UTC on 29 November. Each check annotation says GitHub Actions
encountered an internal error. No job has a test-failure conclusion; cancelled
log retrieval returns `BlobNotFound`. The failed-jobs retry ends without
scheduling any jobs. The original workflow remains failed and is not counted as
a clean first attempt. The existing public acceptance workflow is dispatched
against the same immutable tag. [Run 46218983489](https://github.com/mylife-inc/Zellij/actions/runs/46218983489)
passes all 18 jobs on its first attempt: all six public native installations,
six cached PDF checks, both image architectures, both Next-PDF architectures and
both website-template checks. It downloads the existing artifacts without
rebuilding or republishing them.

Independent Intel Mac public acceptance passes against both repositories,
including installers, upgrade protections, authoring, rich builds, validation,
watch recovery, editable sources, cached development with real browser reloads,
offline restart, shutdown and templates. The installed local CLI matches the
verified public archive and passes default-home cold generation, offline rebuild
and offline validation with an empty system PATH.

The same repository showcase was built from public rc.25 and rc.26 downloads,
with isolated resource homes and empty PATH. The [header comparison](evidence/rc26-public-header/README.md)
opens the generated home page using `file://` in Chromium and WebKit. Rc.26
omits only filter interpolation, retains transform/background/border transitions,
and preserves the Cupertino frosted endpoint. Both versions disable transitions
under reduced motion. Neither run makes HTTP requests or reports browser errors.
This verifies the published change, not every route or the historical root cause.

## Channels and guides

Both owned channel PRs pass four native lifecycle jobs each. Their published
recipes match the verified release attachments exactly. Homebrew PR #2 merges
as `5f7be48`; Scoop PR #2 merges as `43ad977`. Merge commits skip redundant
automatic jobs, and explicit workflows exercise the full lifecycle with an
actual rc.25-to-rc.26 upgrade. Homebrew `46220130556` passes all four jobs;
Scoop `46220138719` passes all four too, both runs on attempt 1. Every job log
confirms the actual old and new executable versions.

The installation guide draft passes strict local validation and documentation
workflow `46212743903`: 46 original plus 15 added routes, 282 original heading IDs,
82 compatibility mappings and 29 byte-identical original images, with no captured
browser errors. Evidence-only edits preserve those validated site inputs.
PR #278 merges as `699978b`, tree-identical to final guide head `e7c4c2e`.
Runtime inputs match the qualified release tag; site inputs match validated
head `c882c0b`. The merge skips redundant full source/image jobs; the existing
documentation workflow is explicitly dispatched for an independent production
build, preservation check and publication.

Production [run 46220955686](https://github.com/mylife-inc/Zellij/actions/runs/46220955686)
passes both jobs on attempt 1. Its verified receipt identifies source `699978b`
and deployment `6b0b9df19c60b30f4731fb13`, published on 29 November at 03:37:34 UTC.
Ten live Quickstart/CLI pages return HTTP 200, contain the expected rc.26
instructions and hydrate without captured browser errors. Both release pages
link to the exact verified documentation revision. A fresh inventory confirms
all 58 assets in each repository and both release tags remain unchanged.

The historical rendering root cause and separate documentation hydration finding
remain open. Deferred provider/catalog verification and retirement are separate;
no old distributions are removed here. This is not stable 1.0 or a zero-bug claim.
