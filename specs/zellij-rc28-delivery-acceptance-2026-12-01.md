# Rc.28 generated delivery acceptance — 1 December 2026

Status: prepared; local generator, HTTP/metadata and workflow checks pass.
Hosted qualification and the resulting integration/publication receipts remain
required. [Machine-readable evidence](evidence/zellij-rc28-delivery-acceptance-2026-12-01.json)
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

## Qualification and delivery boundary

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
