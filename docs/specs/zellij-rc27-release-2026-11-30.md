# Rc.27 watch-layout release — 30 November 2026

Status: blocked before native publication. The immutable rc.27 tag is retained
as a failed candidate. Rc.26 remains the published installation target. The
replacement candidate is rc.28; the rc.27 tag and any published images stay
unchanged.

## Scope

This candidate packages the [flat-folder watch correction](zellij-watch-layout-2026-11-29.md)
from PR #285, merged as `c577075`. A running watch or preview no longer silently
switches to `content/` when a versioned configuration is added. It reports the
layout change, preserves the last good preview and recovers when the original
layout is restored. Intentional layout conversion requires stop/restart.

The Rust workspace and standalone Docker recipe advance to `0.2.0-rc.27`.
The installed-archive acceptance driver now runs all six existing real CLI
layout scenarios, extending them to all six native packages and public downloads.
There is no command, schema, template identity or PDF licensing change.

## Qualification and delivery

Fresh source CI, the ordinary local pre-tag checks, exact-tag release and
public-download acceptance are required. The source regression already passes
on Linux/macOS/Windows; four extra cached rich scenarios pass offline. Those
prior checks do not substitute for this candidate's package qualification.

After publication, update the owned Homebrew/Scoop channels and verify actual
rc.26-to-rc.27 upgrades. Update and publish the installation and watch/view
guides only after the public candidate is verified. Record exact source,
workflow and artifact identities with their actual outcomes.

Provider/catalog acceptance and distribution retirement remain separate.
Historical browser rendering and hydration findings remain open. No old
releases or images are removed by this work.

## Source PDF artifact-upload failure

Source CI `46401517625` passes all 37 executable jobs on attempt 1, including
36 installed layout scenarios across six native targets and 556 browser cases
without retries. Local qualification passes 865 Rust tests, 556 engine tests,
41 release guards, strict guide validation and the actual Mac package checks.
The pre-tag dependency audit reports no advisories.

Separate PDF run `46401517632` completes all compiler/CLI assertions, including
all 20 Intel Mac manuscripts and its real offline PDF/renderer checks. Its
Intel job `141789373259` then fails in `actions/upload-artifact@v7` with
`Failed to CreateArtifact: Unable to make request: ENOTFOUND`; aggregation is
skipped. The [unaltered relevant log lines](evidence/zellij-rc27-pdf-upload-2026-11-30.txt)
retain the original outcome. This is an artifact-service DNS failure, not a
failed PDF assertion. Only the failed job and dependent aggregation are retried
on unchanged source. The targeted retry completes successfully and aggregation
passes: all nine PDF jobs are successful. The original attempt remains a failed
workflow attempt; it is not counted as a clean first pass.


## Qualified source and immutable tag

PR #287 merges as `cde887b`, tree-identical to qualified `5345298`. The tag
`v0.2.0-rc.27` points to that merge. A fresh pre-tag dependency audit has no
findings. Local preflight is unchanged after qualification; no tests, source
or deadlines are altered for the infrastructure retry. Tagged release
`46414144399` performs fresh package publication and public acceptance.
The [release evidence](evidence/zellij-rc27-release-2026-11-30.json) retains
source identities, all job conclusions and the six installed-platform records.


## Tagged release blocked by Windows asset-lock recovery

Release job `141835427473` fails during Windows x64 cached-development browser
acceptance. The last content-removal edit encounters `EPERM` when renaming the
served asset directory. The watcher records the failed snapshot as attempted
and never retries it without another source edit. Consequently, the real browser
check cannot observe the requested asset removal. This is distinct from the
source PDF artifact-service failure and from the historical browser timing cases.

The remaining release jobs were cancelled after the product failure to stop
work on an unpublishable candidate. Failed/cancelled jobs are not passing gates.
The release policy prevents native publication when any native package fails.
Do not rerun rc.27 for publication or move its tag. Correct the watcher and
qualify a new rc.28 candidate. Preserve the [original failure lines](evidence/zellij-windows-asset-lock-2026-11-30.txt).
