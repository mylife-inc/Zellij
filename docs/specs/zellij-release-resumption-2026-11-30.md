# Resumable release publication — 30 November 2026

## Problem and correction

Rc.28 release run `46432779975`, attempt 2, loses an upload connection after
57 of 58 development-repository assets are present. The original failure remains
recorded in the [rc.28 delivery evidence](zellij-rc28-release-2026-11-30.md).
Recovery preserves completed uploads, restores the one missing original archive,
then publishes a verified mirror. A routine job retry must support that same
preservation behavior automatically.

`scripts/publish-release.mjs` replaces the release-upload action in both tagged
publication destinations. It hashes every local file and verifies the combined
archive checksums and any sidecars before contacting GitHub. It finds existing
drafts through paginated release listings, including drafts whose tag does not
yet exist. Before uploading anything, it verifies the entire remote inventory:
names, uploaded state, sizes, SHA-256 digests and unique asset IDs.

The publisher adds missing files one at a time. A lost upload response triggers
an inventory check; matching completed bytes count as success. An absent asset
can be retried, with at most three upload attempts per file. Read requests also
have bounded transient retries. Existing files are never deleted or replaced.
Existing release titles, bodies, guide links and tags remain untouched. A fresh
release is created as a draft and becomes public only after its full inventory
passes verification. An uncertain create or publish response is reconciled
against GitHub before further action. Stable/latest and prerelease behavior
continue to come from the checked release policy.

The workflow saves receipts with release IDs, preserved and newly uploaded asset
IDs, sizes, digests and the last completed stage, including on failure. They
contain no credentials. The normal public-download acceptance workflow still
runs after successful publication; upstream qualification gates are unchanged.

## Reproducible publication inputs

The previous WinGet `zip -X` command retained source modification times. A retry
could therefore regenerate different bytes for an otherwise identical manifest
bundle. `scripts/package-winget.mjs` now writes ordered ZIP entries with a fixed
1980 timestamp, fixed permissions and stored contents. The archive can be rebuilt
identically after input timestamps or modes change. This uses Python's standard
library on the release runner; it adds no prerequisite to the installed `zel`.
Template archives already normalize metadata and remain unchanged.

This workflow change applies to future release tags. It does not rewrite an old
tag's workflow, replace rc.28's existing WinGet ZIP or bump the CLI version.
Rebuilt upstream native/runtime artifacts with different bytes are deliberately
rejected against an existing release. Retry only failed publication jobs when
the original qualification and build artifacts are available.

## Recovery procedure and boundaries

1. Inspect the failed job and its `release-publication-<attempt>` receipt.
2. Retry failed jobs against the same immutable tag and original build artifacts.
   Matching completed assets are preserved and only missing files are uploaded.
3. If the job reports a conflicting digest, unexpected file, missing server digest
   or incomplete `starter` asset, investigate before making any changes. The
   publisher leaves that state intact and does not automatically delete anything.
4. Verify successful public acceptance before calling delivery complete.

For an inspection without any writes, supply an exact original asset directory:

```sh
node scripts/publish-release.mjs mylife-inc/Zellij v0.2.0-rc.28 \
  /path/to/original-assets /path/to/release-notes.md --check \
  --receipt=/path/to/primary-check.json

node scripts/publish-release.mjs mylife-inc/releases v0.2.0-rc.28 \
  /path/to/original-assets /path/to/release-notes.md --scope=zellij --check \
  --receipt=/path/to/shared-check.json
```

The maintainer supplies `GH_TOKEN` through the environment with access to the
intended repository. Check mode neither creates nor promotes drafts and fails
if an expected file is missing. Upload URLs are restricted to the intended
GitHub repository/release, redirects are rejected, and errors omit response
bodies and transport internals. This helper is release tooling, not a new CLI
command or a replacement for upstream source, native and PDF qualification.

## Verification

Implementation commit `47939b7` lands through
[PR #291](https://github.com/mylife-inc/Zellij/pull/291) as `54c11d5`, tree-identical
to qualified source `1fe44b8`.
[Source CI 46532521217](https://github.com/mylife-inc/Zellij/actions/runs/46532521217)
passes all 38 executable jobs on attempt 1, with one conditional job skipped.
All six native packages and installer lifecycle checks pass. The hash-verified
browser report records 556 expected cases, 173 conditional skips, zero retries
and zero runner errors. Local verification passes all
30 publisher/archive cases, all 79 release-tool cases and all 212 tests in the
workflow's tooling gate. `actionlint` passes for both changed workflows.

These tests cover partial-publication resumption across processes,
no-op reruns, lost and truncated responses, a real socket disconnected after the
server commits an upload, bounded failures, credentials/endpoint handling,
paginated drafts/assets, metadata preservation, immutable releases, conflicts,
incomplete placeholders and reproducible WinGet ZIP contents. Workflow lint and
release-policy guards cover both destinations and retained qualification gates.

Read-only execution against both existing rc.28 releases verifies all 58 assets
per repository, matching 1,533,193,859 local bytes, with zero uploaded files.
The receipt IDs are development release `463520521` and shared release
`463526384`. No release page, asset, tag, image or installer channel is modified.

The [compact evidence](evidence/zellij-release-resumption-2026-11-30.json)
records those read-only checks, including comparison with the prior published
asset IDs and digests. A future candidate still needs real publication acceptance; synthetic recovery tests and
read-only rc.28 checks do not claim an actual new release has been published.

Qualification also exposes a [Mac executable-fixture failure](zellij-runtime-probe-fixture-2026-11-30.md)
after two separate runner-capacity cancellations. The fixture correction keeps
its original assertions and deadlines and changes no production runtime code.
Fresh source qualification passes as recorded above. The separate macOS 15/26
comparison passes all 16 full-crate runs per fixture and all 16 fresh released
CLI copies per platform. It does not reproduce or explain the original failure;
the original attempts and both hash-verified diagnostic artifacts remain retained.
No diagnostic runtime instrumentation ships from that investigation.

## Live draft follow-up

The [live draft acceptance](zellij-release-draft-recovery-2026-11-30.md) subsequently
passes in both publication repositories using their actual release token types.
Five fresh-process phases verify a deliberately discarded successful upload
acknowledgement, interruption/resumption, no-op inventory checks and conflict
rejection. Both owned drafts are removed and independent checks preserve all
existing releases/assets/tags. This extends the original read-only evidence;
full tagged promotion and public acceptance remain for the next candidate.
