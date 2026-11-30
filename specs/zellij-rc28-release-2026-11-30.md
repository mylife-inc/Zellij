# Rc.28 watch and Windows recovery release — 30 November 2026

Status: source preparation. Rc.26 remains the published candidate. Rc.27 failed
before native publication; its tag and partial images remain unchanged.

Rc.28 includes the [flat-folder watch correction](zellij-watch-layout-2026-11-29.md)
and [Windows asset-lock recovery](zellij-windows-asset-lock-2026-11-30.md).
The latter was discovered during rc.27 tagged qualification after its source
checks passed. A failed directory rename no longer leaves an unchanged valid
edit permanently unprocessed after a Windows sharing denial clears.

The Rust workspace and standalone recipe advance to rc.28. Command syntax,
template identities and PDF licensing remain unchanged. Fresh source, native
Windows and tagged/public acceptance are required. Owned channels, local
installation and public guides update only after verified native publication.
The [rc.27 record](zellij-rc27-release-2026-11-30.md) preserves the failed attempt;
it must not be presented as a successfully published native release.

Initial qualification also exposes a retained Linux ARM development session
(`46420123675` / `141853205467`). The [cleanup record](zellij-development-cleanup-2026-11-30.md)
retains the original failure, limits of its diagnostics and the bounded explicit
cleanup correction. The earlier Windows warning-deduplication draft is superseded
by native-shaped error coverage. Fresh qualification of the final source is required.
