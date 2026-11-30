# Rc.27 watch-layout release — 30 November 2026

Status: source preparation. Rc.26 remains the published installation target
until the new candidate passes source, packaged and public acceptance.

## Scope

This candidate packages the [flat-folder watch correction](zellij-watch-layout-2026-11-29.md)
from PR #285, merged as `c577075`. A running watch or preview no longer silently
switches to `content/` when a versioned configuration is added. It reports the
layout change, preserves the last good preview and recovers when the original
layout is restored. Intentional layout conversion requires stop/restart.

The Rust workspace and standalone Docker recipe advance to `0.2.0-rc.27`.
The installed-archive acceptance driver now runs all six existing real CLI
layout scenarios, extending them to all six native packages and public downloads.
There is no command, schema, template identity or PDF licensing change.

## Qualification and delivery

Fresh source CI, the ordinary local pre-tag checks, exact-tag release and
public-download acceptance are required. The source regression already passes
on Linux/macOS/Windows; four extra cached rich scenarios pass offline. Those
prior checks do not substitute for this candidate's package qualification.

After publication, update the owned Homebrew/Scoop channels and verify actual
rc.26-to-rc.27 upgrades. Update and publish the installation and watch/view
guides only after the public candidate is verified. Record exact source,
workflow and artifact identities with their actual outcomes.

Provider/catalog acceptance and distribution retirement remain separate.
Historical browser rendering and hydration findings remain open. No old
releases or images are removed by this work.
