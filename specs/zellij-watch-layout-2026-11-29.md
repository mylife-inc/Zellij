# Flat-folder watch layout correction — 29 November 2026

Status: source correction `1c083bb` is merged in
[PR #285](https://github.com/mylife-inc/Zellij/pull/285) as `c577075`,
tree-identical to qualified source `8c22aa5`. The current published candidate
remains rc.26. No release asset is overwritten.

## Reproduced behavior

A real downloaded rc.26 CLI starts `zel view <plain-folder> --watch` on Markdown
at the folder root. Adding a valid `version: 1` / `renderer: portable` `zel.yaml`
while it runs silently switches the builder to `content/`. The original root
home page disappears from the preview, which publishes the nested home without
reporting a layout change. The new CLI regression also fails for `zel watch`:
it validates the newly selected layout as though the session had started there.
The fixtures are synthetic and use no installed external build tools.

The shared snapshot code returned early for a flat directory before checking
its current configuration. Configured roots and explicitly named configuration
files already enforced the initial layout; ordinary flat-directory selections
did not. Two new snapshot regressions fail against the unchanged source.

## Correction

Load and compare the current layout before taking the flat-folder snapshot.
Plain folders still need no `zel.yaml`, and legacy unversioned presentation
settings remain editable. A newly introduced versioned layout is rejected for
the active session. Validation reports the mismatch; a preview retains its
last successful export and revision, and exposes the error through its existing
notice. Restoring the original layout allows the next valid edit to succeed.
To adopt the new layout intentionally, stop the command and restart it.

This shared guard covers portable and rich snapshots. It does not change
one-shot builds, directory discovery, export ownership, renderer defaults,
package acquisition, or the intended behavior of configured/named inputs.
The public `watch` and `view` guides describe the stop/restart workaround for
released rc.26 and distinguish the source correction from a published candidate.

## Verification

The [evidence](evidence/zellij-watch-layout-2026-11-29.json) records the released
reproduction, before/after assertions and qualification status.

- Both new snapshot tests fail before the correction; all six snapshot tests
  pass afterward. The transition/recovery test covers both renderer selections,
  with and without an existing flat `zel.yaml`.
- All **865 Rust workspace tests** pass, with zero failures and five separately
  hosted cache/provider cases ignored locally under their existing policy.
- Six real CLI cases pass: `watch` and `view --watch`, each with a bare directory,
  a legacy default configuration and an explicit named configuration. They check
  rejection, retained preview bytes/revision, recovery and Ctrl-C shutdown.
  Explicit selection continues to ignore an invalid default `zel.yaml`.
- Four additional rich cases pass with the downloaded rc.26 renderer: validation
  and preview for both `file` and `static`, offline with no external tools on
  `PATH`. Each rejects the transition and recovers; previews preserve their
  previous export bytes and revision during the error.
- Formatting, warnings-denied Clippy, workflow lint, JavaScript syntax and diff
  checks pass. The normal Linux/macOS/Windows portable jobs now run the six cases.

Hosted source CI
[46364964347](https://github.com/mylife-inc/Zellij/actions/runs/46364964347)
passes all 37 executed jobs on attempt 1; one conditional WinGet placeholder
is skipped. The six new CLI scenarios pass on Linux, macOS and Windows (18
hosted observations retained in the evidence). All six native packages and the
Homebrew/Scoop/WinGet lifecycle checks pass. The browser suite passes 556 cases,
with 173 conditional skips, zero retries, zero unexpected failures and zero
runner errors. Chromium and WebKit development reload/recovery checks pass.

Documentation qualification
[46364964304](https://github.com/mylife-inc/Zellij/actions/runs/46364964304)
passes at the same source. Production publication from the merged revision is
complete in [46369110436](https://github.com/mylife-inc/Zellij/actions/runs/46369110436),
with both jobs passing on attempt 1. Its
[original publication receipt](evidence/zellij-watch-layout-documentation-2026-11-29.zip)
matches GitHub's artifact SHA-256 and confirms the exact merged source was
promoted and verified at `zellij.shebka.net`. Fresh HTTP checks of `/cli/watch`
and `/cli/view` confirm the rc.26 workaround and source-only correction are live.

This correction does not resolve the separate historical rendering/hydration
findings, perform provider or catalog acceptance, or authorize a stable 1.0 or
zero-bug claim. Shipping the guard in a later CLI candidate remains separate.
