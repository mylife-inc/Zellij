# Scoped rc.21 retirement — 29 November 2026

Status: complete. PR [#283](https://github.com/mylife-inc/Zellij/pull/283)
merged as `3b79802`, tree-identical to qualified source `8fd0f58`.
The owner approved the exact scope before execution. The
[execution journal](evidence/zellij-rc21-execution-journal-2026-11-29.json) and
[verification evidence](evidence/zellij-rc21-retirement-2026-11-29.json)
record the completed operation. This plan is spent and must not be reused.

## Preservation arrangement

Both existing rc.21 release records and Git tags remain. Each release retains the
original PDF runtime, complete corresponding-source archive and checksum sidecars
at their original URLs, along with all nine immutable templates, their catalog
and the original SHA256SUMS: 15 byte-identical assets per release. The combined
checksum file remains historical and lists retired files as well; the PDF-specific
sidecars verify the retained pair directly.

The release pages are marked as archival PDF/template distributions and
link to the verified rc.26 candidate. Their obsolete installation and
container instructions were replaced by that explicit notice. Old release
text remains in the committed execution plan. The PDF licensing grant, notices,
source accessibility and root product terms are unchanged. This approach needs
no archive relocation, source repackaging or tag movement.

## Exact scope

The [new execution plan](evidence/zellij-rc21-execution-plan-2026-11-29.json)
records two exact release IDs, 62 obsolete assets and 14 exclusive base-image
version identities. The release assets total **698,871,746 bytes** across both
repositories; this is payload size, not measured physical storage reclaimed.
They comprise the native binaries/checksums, standalone installers, renderer
packages/checksums, editable website source bundle/checksum and package-manager
recipes. The four rc.21 base-image tags and their exclusive children are removed.
No release, Git tag or acceptance-image version was deleted.

The plan protects all 32 tag references, 20 other release records (including
unrelated products), 260 tagged-image manifest dependencies and 4,800 unreferenced
image-history versions. Main, unknown tags, shared children, retained PDF pairs,
current/upgrade/catalog/compatibility inputs and rc.19 provider fixtures remain
outside the removal set. Snapshot heads cover Zellij, the shared release mirror
and both owned package-manager repositories.

## Execution safeguards

`retire-rc21-assets.mjs` is a distinct exact-scope executor. It does not reuse or
expand the spent rc.12 or rc.16–rc.18 plans. Default preparation, preflight and
verification modes only read GitHub. Apply requires the intended local owner,
package deletion scopes, a clean committed checkout, the exact plan SHA-256,
successful source CI and a hosted read-only preflight at that exact source.
Nine existing release/guide/channel/delivery gates are checked again. Active
workflows and moved source heads prevent execution.

Before mutation, all retained releases, assets, refs, images and manifest graphs
must match the plan. A journal must be writable before each mutation. Release
metadata can change only to the reviewed archival text. Every asset/image is
re-read immediately before deleting its exact ID. Protected PDF/template assets
are rechecked throughout release cleanup. A failed or lost API response can be
resumed against the same plan/source without broadening the target set. Complete
post-verification requires all selected assets/images absent, archival notices
present and every excluded identity unchanged. This is not a cross-service
atomic transaction.

The inventory workflow adds read-only `rc21-preflight` and `rc21-verify` modes.
No workflow token is allowed to execute this cleanup. Frozen historical review
modes remain dated evidence, not rolling cleanup commands.

## Verification before execution

The 24 new scope/entrypoint tests pass locally, including unknown/shared image
protection, source/tag changes, preservation of unrelated releases and PDF bytes,
journal failure, changed immediate identities, API failure, lost responses,
resumption, wrong owners/scopes, wrong qualification source and active workflows.
The 36 existing retirement tests remain green; workflow lint and diff checks pass.
Thirty fresh public archival downloads match the original byte counts and hashes.
The runtime manifests reference the exact retained corresponding-source archive;
their licensing notices and individual checksum sidecars remain available.

Hosted preflight [46249046475](https://github.com/mylife-inc/Zellij/actions/runs/46249046475)
passes at `8fd0f5876b553733646bad36e65294333f0053d7`, with zero mutation events.
Source CI [46249048525](https://github.com/mylife-inc/Zellij/actions/runs/46249048525)
passes all 37 jobs on attempt 1; one conditional WinGet placeholder is skipped.
The showcase has 556 passes, 173 conditional skips, zero retries and no unexpected
failures. Chromium and WebKit development-reload/recovery checks also pass.

## Completed execution and independent checks

The owner executor ran from 13:22:48 to 13:30:50 PST on 29 November, at the same
qualified source and exact plan hash
`40413499164534443cf431fdbf01dc2da77a3455deb7baf01424e68dc9cd098b`.
Its 156 journal events confirm 62 asset deletions, 14 image-version deletions and
two archival page updates, each recorded before and after the mutation. No API
error or partial execution remains. Local post-verification passes.

Independent hosted verification
[46312577528](https://github.com/mylife-inc/Zellij/actions/runs/46312577528)
passes at the same source, before the merge changes the bound main head. All 32
tag references, 20 other release records, 260 protected manifest dependencies and
4,800 unreferenced image versions match the original plan. Remaining package
counts are 5,023 base, 19 static acceptance and 18 Next acceptance versions.
The destructive workflow job is skipped; this hosted check only reads state.

Fresh anonymous checks after cleanup confirm all 62 retired asset URLs and four
retired image tags return HTTP 404. All 30 retained archival assets download
again and match their original byte counts and SHA-256 values, including both
complete PDF source archives. Fresh Intel Mac rc.26 downloads from both release
repositories pass archive, checksum and tagged-installer verification; both
extracted binaries report `zel 0.2.0-rc.26` and have identical binary hashes.

Fresh image pulls and HTTP acceptance
[46312583536](https://github.com/mylife-inc/Zellij/actions/runs/46312583536)
pass for the current static and Next images. Their digests remain
`sha256:50e7023e401078f88ade53cf60bf5e104b37480c250041289e4c84f7799cab18`
and `sha256:810ede02598ee3b2f0b0f31dd256c956cafef86955ee73558487f9d8703bfb43`.
The live-provider job is skipped. No image is rebuilt or published by this check.

The original [before inventory](evidence/zellij-rc21-inventory-before-2026-11-29.zip),
[hosted qualification](evidence/zellij-rc21-inventory-qualification-2026-11-29.zip)
and [after inventory](evidence/zellij-rc21-inventory-after-2026-11-29.zip) are
retained locally in this repository. Each ZIP matches GitHub's recorded SHA-256;
artifact IDs, run identities and checksums are in the verification evidence.

Rc.26 remains the active CLI candidate. No native release, installation-channel
change, production documentation deployment, provider deployment or catalog
approval is included. Historical rendering and hydration findings remain open.
The frozen verification binds the pre-merge heads and is not a rolling check;
any future cleanup needs a fresh inventory and a separately reviewed scope.
