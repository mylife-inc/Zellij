# Live draft recovery acceptance — 30 November 2026

Status: both publication destinations pass all five recovery phases and independent
cleanup verification. No candidate, public release, tag or production deployment
is created. Rc.28 remains the current installation target.

## Scope

PR #291's [resumable publisher](zellij-release-resumption-2026-11-30.md) already
passes synthetic recovery tests and read-only inspection of rc.28. This probe
adds real GitHub draft creation and asset uploads with the actual release
credential types: the workflow's `GITHUB_TOKEN` for `mylife-inc/Zellij` and the
existing `RELEASES_GITHUB_TOKEN` for `mylife-inc/releases`.

Diagnostic source `a0b6f163d0506caf780156d25024c9478ed81dd1` is isolated on
`codex/release-publication-probe`. Its workflow and diagnostic scripts are not
merged into product source. The production publisher is byte-identical to
qualified main `a29385d`; its SHA-256 is recorded in the
[compact evidence](evidence/zellij-release-draft-recovery-2026-11-30.json).
The diagnostic's [source](https://github.com/mylife-inc/Zellij/blob/a0b6f163d0506caf780156d25024c9478ed81dd1/scripts/probe-release-publication.mjs)
and [guard tests](https://github.com/mylife-inc/Zellij/blob/a0b6f163d0506caf780156d25024c9478ed81dd1/scripts/probe-release-publication.test.mjs)
remain available at that exact commit.

Each destination receives one uniquely marked draft with four tiny, repository-owned
synthetic assets: an empty ZIP, its checksum files and a text fixture. A guarded
API permits only creation of that draft and uploads to its confirmed ID. It
rejects publication, release edits and unrelated writes. Cleanup requires the
same ID, random ownership marker, tag, exact target commit, draft/prerelease state,
name and known asset contents before removing the draft.

GitHub distinguishes drafts from published releases and supports draft asset
uploads; the probe uses the documented [release API](https://docs.github.com/en/rest/releases/releases)
and [asset API](https://docs.github.com/en/rest/releases/assets). These references
describe the API contract; the results below come from the actual run.

## Method and results

[Run 46600341826](https://github.com/mylife-inc/Zellij/actions/runs/46600341826)
passes all three jobs on attempt 1: guard tests and both destination probes.
Local and hosted tests pass all 30 publisher cases plus 12 diagnostic guard cases;
workflow lint passes. The guards also test refusal when cleanup ownership or
contents change, refusal of foreign endpoints, and blocking publication even
if the deliberate stop is removed.

Each phase runs the unchanged production publisher in a fresh Node process:

| Phase | Result in each repository |
| --- | --- |
| Seed and interrupt | GitHub commits the first upload. The diagnostic deliberately discards its successful acknowledgement; the publisher reconciles it, then the process stops after recording one completed asset. |
| Resume | The original asset ID/digest is preserved and exactly three missing assets are uploaded. Execution stops after complete inventory verification, before promotion. |
| Complete-inventory rerun | Four assets are preserved; zero uploads occur. It again stops before promotion. |
| Read-only check | All four server digests/sizes match; zero uploads occur. |
| Conflicting bytes | A same-size local text change produces the expected remote digest conflict before writes; original fixture bytes are restored. |

The lost acknowledgement is an injected error after a real successful GitHub
response. It is not an observed or induced GitHub transport outage. The separate
publisher unit suite retains its real local socket-disconnection test.

## Cleanup and preservation

The primary draft is release `464426079`; the shared draft is `464426064`.
Both remain drafts throughout and are deleted by their verified identities.
The main command performs cleanup in `finally`; an independent `always` workflow
step checks cleanup again. Fresh authenticated read-only checks afterward confirm
both release IDs return HTTP 404, no probe drafts/tags remain, and the verifier
has draft read access in each repository.

| Destination | Protected releases | Protected assets | Protected tags | Current rc.28 assets |
| --- | --- | --- | --- | --- |
| `mylife-inc/Zellij` | 11 | 480 | 21 | 58 |
| `mylife-inc/releases` | 13 | 492 | 14 | 58 |

Before/after comparisons preserve release identities and relevant metadata,
asset IDs/names/sizes/digests/states, and tag targets. Protected metadata is stored
as hashes rather than copying other release bodies into this test's artifacts.
Both original artifacts total 9,490 bytes and are hash-verified under
[the evidence directory](evidence/release-draft-recovery-2026-11-30).
They contain synthetic assets, phase receipts and cleanup journals only.

## Remaining boundary

Live draft creation, upload reconciliation, resumption, no-op inventory checks,
conflict rejection and owned cleanup are accepted for both actual token types.
Full candidate promotion, generated release notes, large distribution uploads,
mirror delivery through the complete tagged workflow and public-download
acceptance still belong to the next actual candidate. This probe changes no
runtime, command, prerequisite, release channel or production documentation input.
Historical browser timing findings and the earlier copied-executable termination
remain unexplained; these unrelated passing checks do not resolve them.
