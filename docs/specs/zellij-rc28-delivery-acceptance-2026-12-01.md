# Rc.28 generated delivery acceptance — 1 December 2026

Status: complete. Source qualification, integration, both image publications and
fresh-pull inspection pass on their first attempts. [Machine-readable evidence](evidence/zellij-rc28-delivery-acceptance-2026-12-01.json)
records the exact input hashes and verification state.

## Scope

Move the six generated GitHub delivery workflows from rc.26 to the already
published rc.28 CLI and matching engine. Regenerate both registry inspection
targets and configuration hashes at the same time. Fixtures contain only
repository-owned synthetic documentation. CLI behavior and existing native
release assets are unchanged.

The separate Fly, S3, Vercel and combined live-provider workflows retain their
recorded rc.19 pins and remain deferred. Netlify workflows verify builds on pull
requests; their draft publication jobs are outside this migration.

## Preparation

Baseline: `4bf7af59964c49bd65cd70341a68d1d640e22f2c`. Published candidate:
`v0.2.0-rc.28`, source `25d649e2de2ee904e49c8b914778aa0bf309e265`.

- All six configurations select `ci.zel-version: 0.2.0-rc.28`.
- Static and Next publication use their dedicated acceptance packages with the
  `0.2.0-rc.28` tag; generated engine references match that version.
- A fresh download of the published Intel Mac executable passes its sidecar and
  combined checksums; both installers match the immutable tagged source.
- `prepare-delivery-acceptance.mjs --write` regenerates all six workflows using
  that public executable. It and the freshly rebuilt source CLI subsequently
  reproduce every committed YAML byte exactly.
- All six HTTP/metadata tests pass, including stale-target/configuration rejection.
  Actionlint and diff checks pass.
- Publication remains restricted to manual dispatch on `main`. PRs verify builds.
  The independent image inspector remains bound to the saved configuration hashes.

## Source qualification and integration

[PR #294](https://github.com/mylife-inc/Zellij/pull/294) qualifies
`80ba4505cc8120fdc09e9626ad1518b18550e726` and merges as
`61be5ea7c3c1de865235233e229b5434511a16c4`. Both have tree
`91bf6343438f57ce07eec46f70e446ea25f95f60`.

Source CI [46610145228](https://github.com/mylife-inc/Zellij/actions/runs/46610145228)
passes all 38 executable jobs on attempt 1, with one conditional placeholder
skipped. This includes all six native packages, tool-free rich output, platform
preview behavior and Homebrew/Scoop/WinGet lifecycle checks. The Apple Silicon
Homebrew job waits for a runner and passes on its original attempt; no retry
is needed. The showcase passes 556 cases, with 173 conditional skips, zero
unexpected outcomes, zero flaky outcomes, zero retried tests and no runner errors.
Its original artifact and extracted report are SHA256-verified.

All six generated verification workflows pass on attempt 1. Their logs confirm
rc.28 installation. The four publication jobs are correctly skipped on the PR.

| Verification workflow | Run |
| --- | --- |
| Portable | [46610145269](https://github.com/mylife-inc/Zellij/actions/runs/46610145269) |
| Hosted | [46610145254](https://github.com/mylife-inc/Zellij/actions/runs/46610145254) |
| Static image | [46610145124](https://github.com/mylife-inc/Zellij/actions/runs/46610145124) |
| Next image | [46610145289](https://github.com/mylife-inc/Zellij/actions/runs/46610145289) |
| Netlify portable, build only | [46610145131](https://github.com/mylife-inc/Zellij/actions/runs/46610145131) |
| Netlify hosted, build only | [46610145169](https://github.com/mylife-inc/Zellij/actions/runs/46610145169) |

Duplicate main CI/base-image builds are skipped after qualification; merge-tree
identity is verified before publication. Skipped runs are not counted as passes.

## Publication and independent inspection

Both rc.28 tags return HTTP 404 during the original preflight and again
immediately before publication. The rc.26 tags remain available with unchanged
digests and compressed layer totals.

Manual runs at merge `61be5ea` publish static in
[46615497723](https://github.com/mylife-inc/Zellij/actions/runs/46615497723) and
Next.js in [46615503168](https://github.com/mylife-inc/Zellij/actions/runs/46615503168).
Both pass on attempt 1. Image-only inspection
[46615921596](https://github.com/mylife-inc/Zellij/actions/runs/46615921596) passes
both fresh pulls at that same source on attempt 1; its live-provider job is skipped.

| Image | Pulled registry digest | Compressed layers | Change from rc.26 |
| --- | --- | --- | --- |
| `acceptance-static:0.2.0-rc.28` | `sha256:745452baadefa37abf4793845515b5c4057bf21d7f306e4e6af4c91dcace1d96` | 7,290,389 bytes | −7 bytes |
| `acceptance-next:0.2.0-rc.28` | `sha256:4b821f68efdf140562f94047ff9d0c523daaa8de9245764c9e0bed18675e0fc7` | 79,431,294 bytes | +198,550 bytes (0.25%) |

Inspection verifies Linux amd64, nonroot `nginx`/`nextjs` users, startup, the
configured health command, pages/assets and source-file isolation. Anonymous
registry reads independently match both actual pulled digests, verify the index
and platform manifest bytes against their advertised digests, and establish
public availability. Both retained rc.26 baselines remain unchanged. The tiny
static difference is not a claimed optimization; the Next image remains about
79.43 MB in compressed layers. These are fixture sizes, not installed disk use
or total registry storage. Source CI separately covers both Linux architectures.

The readiness table and fixture instructions now reflect completed rc.28 delivery.
The evidence-only follow-up changes no qualified runtime or workflow input.

## Original qualification and delivery boundary

Complete source CI and all six generated verification workflows must pass before
merging. After checking that the merge preserves the qualified tree, run only
static/Next image publication and fresh-runner image inspection. Verify the
registry digests independently and compare compressed layer totals with rc.26:
7,290,396 bytes for static and 79,232,744 bytes for Next. These are fixture-specific
compressed sizes, not installed disk use or total registry storage.

Record original failed or retried attempts rather than replacing them with later
passes. No native candidate, installer-channel update, production documentation
deployment, provider deployment or distribution retirement is part of this task.
Existing release-upload recovery and historical browser investigations keep their
own acceptance boundaries; this migration does not establish zero bugs.
