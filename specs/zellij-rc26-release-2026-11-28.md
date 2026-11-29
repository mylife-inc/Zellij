# Rc.26 header rendering release — 28 November 2026

Status: source candidate preparation. Rc.25 remains the published installation
target until the tagged release and public-download acceptance pass.

## Scope

This candidate packages PR #276's header filter interpolation mitigation
(`af1ecfa`, merged as `36856f5`). It preserves the frosted endpoints and remaining
header transitions. The [rendering investigation](zellij-browser-scheduling-2026-11-28.md#compiler-and-header-filter-comparison)
retains failing controls and 96 passing compiled candidate cases / 480 cycles,
with original deadlines and zero retries. This is bounded evidence, not closure
of every historical rendering delay. The separate hydration finding stays open.

The [development image assertion correction](zellij-dev-reload-assertions-2026-11-28.md)
addresses the later Windows x64 failure on merged main. The original PR passed
37 CI jobs, but that did not supersede this later failure. The candidate requires
fresh native acceptance with navigation-aware assertions and unchanged deadlines.

The Rust workspace and standalone Docker recipe advance to `0.2.0-rc.26`.
There is no command, schema, template identity or PDF licensing change. Published
installation guides remain on rc.25 until verification. Provider/catalog checks
and distribution retirement remain separate; no old versions are removed here.

## Required release gates

- Qualify the final source with normal CI and PDF acceptance.
- Run a fresh dependency audit and the ordinary release helper before tagging.
- Verify all release jobs, all six native targets and matching public assets.
- Independently exercise downloaded artifacts and real owned-channel upgrades.
- Update installation guides after acceptance and verify production publication.
