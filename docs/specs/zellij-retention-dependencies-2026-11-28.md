# Distribution dependency review — 28 November 2026

Status: read-only review complete. This is not an executable deletion plan.
No release, tag, asset or image version was removed.

Follow-up on 29 November: the separately qualified
[rc.21 cleanup](zellij-rc21-retirement-2026-11-29.md) is complete. It preserves
the original PDF runtime/source and template assets in place, and removes only
the reviewed installation assets and exclusive base-image versions. The counts
and candidate decisions below remain the original 28 November observations.

## Observed inventory

Hosted inventory [46233590919](https://github.com/mylife-inc/Zellij/actions/runs/46233590919)
passes at `eb5bcb59ed6da45409e67df54465de57b870b6c9`; its deletion job is skipped.
The [original artifact](evidence/zellij-retention-inventory-2026-11-28.zip)
retains SHA-256 `aff469b1815e7b3f7da8228d65e0c53d8bb22a3460668ce99636f202b61857f9`.
The inventory has no errors. It records ten Zellij releases in each owned release
repository, 5,037 base-image versions, 16 static acceptance versions and 15 Next
acceptance versions. This snapshot precedes the rc.26 acceptance-image publication;
its counts are a dated observation, not expected post-publication state.

The [dependency evidence](evidence/zellij-retention-dependencies-2026-11-28.json)
records exact release assets, tagged-image references and hash-verified manifest
graphs. This inventory filters shared-repository releases to Zellij; an execution
plan must additionally capture and preserve unrelated releases.

## Current retention decisions

| Distribution | Reason or next review |
| --- | --- |
| rc.26 | Current verified CLI, matching engines and owned installation channels. |
| rc.25 | Actual previous-version input for the verified rc.26 Homebrew/Scoop upgrades. |
| rc.24 | Superseded delivery fixtures are being migrated to rc.26. Preserve this focus-regression comparison distribution until a separate review settles its remaining reproduction/compatibility use. |
| rc.21 | Its previous channel-upgrade role has been superseded. No current executable download pin was found in the source/workflow scan; book-template minimum-version constraints do not themselves download rc.21. This is the next cleanup candidate, subject to source/runtime preservation and exact execution review. |
| rc.20 | Retain its separately published PDF runtime and matching source pair in this review. |
| rc.19 | Fly, S3, Vercel and combined live-provider workflows still select this engine. The manual Scoop acceptance default also still names rc.19. |
| rc.15 | Previously recorded WinGet catalog submission uses these public archives. Catalog state is deferred and was not requalified here. |
| rc.14 | `check-winget.mjs` and the repository-owned script-compatibility fixture still use this exact release. |
| rc.11 and rc.13 | Earlier compatibility retention remains unchanged in this review; neither is added to this cleanup candidate. |
| rc.22/rc.23, main, unknown tags, shared manifests, unreferenced history | Keep immutable failure records and every excluded image identity. |
| Template archives and unrelated products | Preserve immutable template identities and unrelated release contents. |

## Rc.21 candidate boundary

Both owned rc.21 releases contain 46 assets each, totaling 1,583,221,514 bytes
across the two repositories. That is the observed release payload, not an approved
delete size. Its PDF runtime and corresponding-source archives have different
hashes from rc.26. A later plan must explicitly preserve their paired availability
and notices under the already-approved PDF distribution arrangement; a newer
archive is not proof of identical historical bytes.

The four rc.21 base-image tags reach 14 version identities that are not reachable
from any other tagged image in this snapshot. Every manifest was checked against
its digest, including child and subject references. The analysis protects 230
other tagged manifest dependencies and all 4,793 unreferenced base-image history
versions. Neither acceptance-image package has an rc.21 tag. Those packages'
24 reachable and seven unreferenced version identities remain excluded.

All nine rc.21 template archives have identical copies in other retained releases.
Eighteen fresh public downloads, covering both repositories, match their recorded
sizes and SHA-256 values. Exact retained tags and asset IDs are in the evidence.

These identities are review evidence only. Before mutation: settle the PDF
preservation arrangement; recheck the retained template copies; refresh release,
asset, tag, manifest, unrelated-product and repository-head inventories; qualify
replacement consumers; and create/test a new exact-scope execution plan. The
completed rc.12 and rc.16–rc.18 plans must not be reused. Existing user
retirement authorization remains in force; this review adds no permission gate.
