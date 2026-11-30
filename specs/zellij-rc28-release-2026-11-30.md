# Rc.28 watch and development recovery release — 30 November 2026

Status: rc.28 is published and installed locally. Both repositories contain
58 matching assets; all 18 independent public acceptance jobs and both-mirror
Mac verification pass. Owned channel recipes are published; actual upgrade
qualification is running. Revised guides are qualified but production publication
is pending. The original release workflow's two infrastructure interruptions
remain recorded below.

## Qualified source

[PR #288](https://github.com/mylife-inc/Zellij/pull/288) merges as `25d649e`,
tree-identical to qualified `e8cb853` (`fffe886` tree). Source CI `46425609572`
passes all 38 executable jobs, with one conditional WinGet job skipped. Cached
PDF `46425609612` passes all nine jobs. Both final-source runs pass on attempt 1.
The hash-verified browser artifact contains 556 expected cases, 173 conditional
skips, zero flaky/unexpected results, zero retries and zero runner errors.

All six native packages pass. Their logs contain 36 installed watch-layout
receipts: watch/view across bare, legacy and explicit configurations on each
native target. Cold cached development, edits, recovery, interrupted downloads,
offline restart, quiet operation and shutdown pass on all six targets. Dedicated
Windows job `141871808071` verifies a real directory rename denial, preserved
assets/manifest/revision, warning deduplication and recovery after releasing the
handle without another source edit. Native compilation now depends on this gate.

Local checks include 562 engine tests with two workers, 868 Rust workspace tests
with two test threads (five hosted-only cases ignored locally), 25 focused
watch/preparation tests, three cleanup fault tests, typechecking, schema drift,
formatting, Clippy and 41 release guards. The final missing-child cleanup refinement
also passes its focused tests and Clippy; final hosted checks cover the complete
source. A pre-tag dependency audit reports zero advisories.

Two earlier local runs retain their failures: the five-second large-asset
Cloudflare mock timed out under concurrent work, and two MDX math tests exceeded
their unchanged 30-second limits while Rust tests were running. The Cloudflare
case passes in isolation; subsequent lower-concurrency full suites pass. Resource
contention was not directly measured, and no test deadline was increased.

## Corrections and retained failures

Rc.28 includes the [flat-folder watch correction](zellij-watch-layout-2026-11-29.md)
and [Windows asset-lock recovery](zellij-windows-asset-lock-2026-11-30.md).
The latter was discovered during rc.27 tagged qualification after its source
checks passed. Failed preparation no longer leaves an unchanged valid edit
permanently unprocessed after a Windows sharing denial clears. Native-shaped
rename errors also test deduplication across generated temporary paths.

The [development cleanup record](zellij-development-cleanup-2026-11-30.md)
preserves the Linux ARM retained-session failure. Explicit removal now retries
transient errors for a bounded interval and reports persistent failure with its
remaining path. Shared caches are outside the removal scope. The original OS
error was not recorded, so the precise original filesystem cause remains unproven.

Preparation iterations are not counted as clean qualification:

- `3f59a84` CI/PDF runs were cancelled for the warning-deduplication correction.
- `57f1d4` / `46420123675` exposes the Linux ARM cleanup failure and a Windows
  fixture import error before acquiring a directory handle. Its associated PDF
  run is cancelled after source changes.
- `d89d46b` / `46422966911` reaches the real-handle assertion, but a metadata-only
  handle does not block rename. The fixture changes to read access without
  delete sharing; its failed denial assertion remains mandatory. Associated
  source/PDF runs are superseded and retained as cancelled/failed evidence.
- `e8cb853` passes the real denial/recovery gate and full final qualification.

The [rc.27 record](zellij-rc27-release-2026-11-30.md) retains the earlier tagged
failure and absence of native publication. Rc.27 must not be described as a
successfully published native release or retried for publication.

## Publication, channels and guides

Tag `v0.2.0-rc.28` points to `25d649e`. The merge skips redundant automatic
jobs after exact tree comparison; release workflow `46432779975` is explicitly
dispatched against the immutable tag. It does not finish as a successful run.

The first attempt cannot acquire an Apple Silicon hosted runner. Job
`141899987557` is cancelled with zero executed steps; GitHub annotations report
failure to acquire a runner after multiple attempts and macOS ARM64 capacity
constraints. The attempt finishes with 30 successful jobs, one cancelled job and
four skipped downstream jobs. All executed checks pass. A targeted retry of that
unstarted native job and its downstream jobs then passes Apple Silicon packaging
and all Scoop/WinGet lifecycle gates.

Attempt 2 has 37 successful jobs but fails publication job `141936389354` with
`other side closed` during concurrent asset upload. The development repository
contains 57 completed uploads; only the Intel Mac CLI archive is missing. The
shared mirror release is absent. The original failed workflow remains recorded;
re-running publication would replace successful asset uploads, so recovery uses
only the missing original artifact. Its original Actions ZIP digest and published
sidecar checksum are verified before uploading the missing archive without
replacement. All 57 existing asset IDs/digests and the release body are preserved.
All 58 assets are freshly downloaded and checked against GitHub digests and the
combined checksum manifest before publishing an exact-byte mirror. Independent
[public acceptance `46445819318`](https://github.com/mylife-inc/Zellij/actions/runs/46445819318)
then passes all 18 jobs on attempt 1 against the existing immutable tag and
artifacts: six native installs, six cached-PDF checks, both image architectures,
both Next-PDF architectures and both website-template checks. The failed release
workflow is not reclassified as a successful first attempt.

Independent Intel Mac public acceptance passes against both repositories,
including browser-backed cached development and all six watch-layout scenarios.
The local CLI is upgraded from rc.26 and its hash matches the verified public
archive. Bundled `product-studio` generation, a cold rich build, offline rebuild
and offline validation pass with the default resource home and an empty PATH.
The Intel Mac executable remains 19,716,536 bytes, unchanged in size from rc.26;
the optional runtimes remain separate downloads.

Both channel PRs #3 pass all four lifecycle jobs each. The Homebrew recipe merges
as `c79ebfe` and the Scoop recipe as `d9c45ce`, each matching the qualified tree
and exact release attachment. Explicit actual rc.26-to-rc.28 upgrade workflows
`46449470814` (Homebrew) and `46449490669` (Scoop) are running.

The revised guide inputs pass documentation qualification `46422267174` at
`5aaafed`: 46 original routes plus 15 additions, 282 original heading IDs,
82 compatibility mappings, 29 byte-identical images and no captured browser
errors after hydration. Later guide merges change only Rust, acceptance fixtures,
workflows and evidence, preserving the validated site/engine inputs.
Production guide publication and final upgrade receipts remain pending.

Command syntax, template identities and PDF licensing are unchanged. Historical
browser rendering and documentation hydration findings remain open. Live provider
and catalog verification remain deferred. No distributions are retired here,
and this candidate makes no stable 1.0 or zero-bug claim.

## Release automation follow-up

Harden the upload path to resume only missing assets after transport failures,
verifying existing digests and preserving their IDs and bytes. This recovery did
not change CLI code or tagged artifacts, and should not require replacing an
already completed upload. The runner-capacity cancellation remains an external
scheduling issue.
