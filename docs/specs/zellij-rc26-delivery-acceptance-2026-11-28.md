# Rc.26 generated delivery acceptance — 28 November 2026

Status: complete. [Machine-readable evidence](evidence/zellij-rc26-delivery-acceptance-2026-11-28.json)
records source and job identities, image digests and verification limits.

## Scope

Move the six generated GitHub delivery workflows from rc.24 to the already
published rc.26 CLI and matching engine. Regenerate both registry inspection
targets and configuration hashes with them. Only repository-owned fixtures are
used. CLI behavior and native release artifacts are unchanged.

The separate Fly, S3, Vercel and combined live-provider workflows retain their
recorded rc.19 engine pins. They remain deferred and are not dispatched here.
Netlify workflows verify builds on pull requests; their draft publication jobs
are not dispatched. Historical acceptance and failure records remain preserved.

## Preparation

Baseline: `eb5bcb59ed6da45409e67df54465de57b870b6c9`. Published candidate:
`v0.2.0-rc.26`, source `9a4c47e9bbb1e6f3f3704adaee34427eaecd940a`.

- All six configurations select `ci.zel-version: 0.2.0-rc.26`.
- Static and Next publication select their dedicated acceptance packages with
  the `0.2.0-rc.26` tag. Generated engine pins follow the same version.
- `prepare-delivery-acceptance.mjs --write` uses the verified public rc.26
  executable. Both that executable and the current source build reproduce
  all six committed workflows exactly.
- All six HTTP/metadata tests pass, including rejection of stale image targets
  and changed configuration bytes. Actionlint and diff checks pass.
- Publication still requires manual dispatch on `main`; pull requests only
  verify builds. Configuration hashes bind the independent image inspector to
  the exact generation inputs.
- The readiness table now reflects already-completed rc.26 installation,
  owned-channel upgrades and public guide delivery.

## Qualification

[PR #281](https://github.com/mylife-inc/Zellij/pull/281) qualifies
`249051b04d2b4075c447350cfa76afd0557a5945` and merges as
`46b4f90c73af705857169481ec33464143434eec`. Both have tree
`9ca1049963b4219f44b3ebb04007d8d70beb6318`.

CI [46233578948](https://github.com/mylife-inc/Zellij/actions/runs/46233578948)
passes all 37 executable jobs on attempt 1, with one conditional placeholder
skipped. The showcase passes 556 cases, with 173 conditional skips, zero retries,
zero unexpected outcomes and no runner errors. Chromium/WebKit development
reload and invalid-edit recovery checks pass.

All six generated verification workflows pass on attempt 1. Their logs confirm
rc.26 installation; both hosted exports use the rc.26 renderer cache. All four
publication jobs are skipped on pull requests, as intended.

| Verification workflow | Run |
| --- | --- |
| Portable | [46233578936](https://github.com/mylife-inc/Zellij/actions/runs/46233578936) |
| Hosted | [46233578918](https://github.com/mylife-inc/Zellij/actions/runs/46233578918) |
| Static image | [46233578923](https://github.com/mylife-inc/Zellij/actions/runs/46233578923) |
| Next image | [46233578939](https://github.com/mylife-inc/Zellij/actions/runs/46233578939) |
| Netlify portable, build only | [46233578917](https://github.com/mylife-inc/Zellij/actions/runs/46233578917) |
| Netlify hosted, build only | [46233578942](https://github.com/mylife-inc/Zellij/actions/runs/46233578942) |

Duplicate automatic main CI/base-image builds were skipped after source
qualification; merged-tree identity was verified before publication. Skipped
runs are not counted as additional passing evidence.

## Publication and independent pulls

Manual main runs publish the static image in
[46235770876](https://github.com/mylife-inc/Zellij/actions/runs/46235770876) and
the Next image in [46235772797](https://github.com/mylife-inc/Zellij/actions/runs/46235772797).
Both pass on attempt 1 at `46b4f90`. Fresh-runner inspection
[46235926974](https://github.com/mylife-inc/Zellij/actions/runs/46235926974)
passes both images at that same source on attempt 1; its live-provider job is
skipped. Each pulled tag agrees with the regenerated, hash-bound metadata.

| Image | Pulled registry digest | Compressed layers | Change from rc.24 |
| --- | --- | --- | --- |
| `acceptance-static:0.2.0-rc.26` | `sha256:50e7023e401078f88ade53cf60bf5e104b37480c250041289e4c84f7799cab18` | 7,290,396 bytes | +22 bytes |
| `acceptance-next:0.2.0-rc.26` | `sha256:810ede02598ee3b2f0b0f31dd256c956cafef86955ee73558487f9d8703bfb43` | 79,232,744 bytes | −29,515 bytes |

Checks cover Linux amd64, nonroot `nginx`/`nextjs` users, startup, the image's
health command, expected pages/assets and source-file isolation. Anonymous
registry reads independently resolve the same tag digests and confirm public
access. Manifest and configuration bytes match their advertised digests. Sizes
are compressed layer totals for these fixtures, not installed sizes or measured
registry storage savings. Source CI separately covers both Linux architectures.

The [read-only retention review](zellij-retention-dependencies-2026-11-28.md)
identifies rc.21 as a candidate for a later scoped cleanup, preserving current,
upgrade, compatibility, catalog and deferred-provider inputs. It records the
PDF source/runtime preservation boundary and 18 fresh retained-template checks;
it does not delete anything or reuse an old execution plan.

Rc.26 remains the published native candidate. No new native release, channel
update, production documentation deployment, provider deployment or retirement
occurred. Deferred providers still require rc.19. Historical browser findings
and the PDF Wasm mitigation remain separate; these checks do not establish
zero bugs or stable 1.0 readiness.
