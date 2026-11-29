# Scoped rc.21 retirement — 29 November 2026

Status: prepared; hosted qualification and execution pending. No remote mutation
has occurred at this preparation checkpoint.

## Preservation arrangement

Keep both existing rc.21 release records and Git tags. Retain the original PDF
runtime, complete corresponding-source archive and their checksum sidecars at
their original URLs. Preserve all nine immutable templates, their catalog and
the original SHA256SUMS. Each release keeps 15 byte-identical assets. The combined
checksum file remains historical and lists retired files as well; the PDF-specific
sidecars verify the retained pair directly.

The release pages will be marked as archival PDF/template distributions and
will link to the verified rc.26 candidate. Their obsolete installation and
container instructions will be replaced by that explicit notice. Old release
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
No release, Git tag or acceptance-image version is deleted.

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
Fresh public archival downloads, hosted preflight, source CI and final execution
receipts are recorded as they complete. Rc.26 remains the active CLI candidate;
provider deployments, catalog approval and historical browser findings remain
separate.
