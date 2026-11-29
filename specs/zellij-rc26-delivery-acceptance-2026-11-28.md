# Rc.26 generated delivery acceptance — 28 November 2026

Status: local preparation complete; remote qualification and publication pending.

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

## Pending qualification

Run all six generated verification workflows and required source CI. After
qualification and merge, publish both acceptance images, independently pull
and inspect them on fresh runners, then compare anonymous registry digests and
compressed layer sizes. Record exact source, job, artifact and image identities.
No provider deployment or obsolete-release deletion is included in this step.
