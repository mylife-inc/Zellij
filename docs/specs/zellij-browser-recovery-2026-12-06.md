# Navigation scheduler recovery — 6 December 2026

Status: source qualification passes and recovery is merged through
[PR #296](https://github.com/mylife-inc/Zellij/pull/296). Published rc.28 has not
changed; original native browser and hydration causes remain unproven.
[Machine-readable evidence](evidence/zellij-browser-recovery-2026-12-06.json)
retains the failing control and passing candidate results.

## Evidence and scope

Baseline: `c2a56fa`. Current published candidate: rc.28. The
[earlier scheduling investigation](zellij-browser-scheduling-2026-11-28.md)
retains responsive DOM/timers alongside missing frame callbacks and stale More
menus. The shipped header-filter mitigation remains. This change addresses the
application's dependence on rendering callbacks, without claiming the native
stall or the separate hydration timeout has been explained.

A new controlled browser fixture withholds application animation callbacks and
the navigation ResizeObserver while native rendering, ordinary window resize
events, timers and React commits continue. Grow and shrink cases fail before the
change in Chromium and WebKit: all four retain the old More state at the existing
five-second assertion deadline. The corrected build passes all four cases,
including keyboard focus restoration. Delayed delivery cannot undo the recovered
layout or steal a newer focus choice. These are injected scheduler faults, not
natural reproductions of the native browser defect.

## Navigation recovery

- A shared task scheduler prefers the next animation frame and uses a 100 ms
  timer backstop. The winner cancels both registrations; cancellation and late
  callback delivery cannot execute the task twice.
- Overflow measurements coalesce pending work. Window resize and visibility
  events can schedule recovery independently of ResizeObserver. There is no
  continuous polling when the page is idle.
- Both overflow and desktop/mobile focus restoration use the same bounded
  scheduler. Existing live-intent and matching-commit guards remain unchanged.
- Unmounting removes event listeners, observers and pending frame/timer work.
  Timers are not a hard wall-clock guarantee under browser throttling, and cannot
  repair a blocked JavaScript thread or force a native compositor to paint.

[requestAnimationFrame](https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame)
and [ResizeObserver](https://developer.mozilla.org/en-US/docs/Web/API/ResizeObserver)
are tied to rendering. The backstop reduces the navigation dependency on that
schedule; it does not change their browser semantics.

Existing callback-order tests now hold both a queued frame task and its paired
timer. They continue to exercise the same focus ordering. The new recovery tests
hold only frame/observer callbacks, so the actual timer remains enabled.

## Hydration evidence

The old immediate snapshot reads geometry/computed styles, which can force
layout before any evidence is returned. Failure capture now first returns
attribute-only DOM state, including theme-control labels and document readiness.
Geometry and frame/timer observations follow within the same 1.5-second bound.
Two regressions fail before this change and pass afterward: a geometry read that
throws, and an unresponsive geometry evaluation. Both retain the already-read
hydration label. All eight capture tests pass.

This corrects a diagnostic blind spot. It does not prove the historical page had
hydrated, relax the 15-second readiness assertion, or close that original finding.
No observers or heartbeat loops are installed on the ordinary passing path.

## Local validation

- Four controlled browser cases fail before and pass after, with zero retries.
- All 98 desktop/mobile navigation cases pass, with 54 device-conditional skips,
  zero retries, unexpected outcomes or runner errors.
- All 567 engine tests pass; all ten scheduler/item-fitting tests pass.
- Engine and showcase typechecks, engine packaging and production showcase build
  pass. The timer test shim's initial TypeScript declaration was corrected before
  the passing build. An earlier browser setup attempted to start before its build
  completed; it ran zero cases and is excluded from control results.
- The documentation export preserves 46 original plus 15 added routes, 282
  original heading IDs, 82 compatibility mappings and 29 byte-identical images.
  All six real browser acceptance regressions pass, including missing hydration.
- Local qualification preceded the hosted acceptance below. No native release
  or production deployment has occurred.

The owner-approved [pre-1.0 roadmap](zellij-pre-1.0-roadmap-2026-12-06.md) places
bibliography/styles/fonts next, followed by import compatibility, Kie refinement,
a joint section-syntax design discussion, themes and sidebar appearances. Keep
original unresolved findings visible while advancing that work.

## Qualification dependency correction

The first hosted run `47712900793` at `4fbf442` stops its Engine job at the
full dependency audit: Mermaid's main-workspace DOMPurify lock was still 3.4.17.
The original log is retained and hashed in the evidence. The advisory
[GHSA-hrxw-jjj6-2g2j](https://github.com/advisories/GHSA-hrxw-jjj6-2g2j)
requires 3.5.0 or later. Both the main and optional development locks now use
3.5.1; these are the only dependency entries changed. The optional lock was
already on patched 3.5.0. No audit exception or retry is used to bypass this
failure.

Fresh installation, production/full/optional-runtime audits, all workspace
typechecks, all 567 engine tests and seven audit-policy tests pass with the
updated lock. Full source qualification must run on the updated commit.

The updated-lock run `47713479622` at `1c868da` correctly rejects the stale
committed portable Mermaid bundle. Regenerate the bundle, source hashes and
exact-version notices with the existing maintainer generator; the CLI must not
retain the old sanitizer. Its byte comparison now passes. A freshly rebuilt
Rust CLI passes the existing Chromium and WebKit Mermaid scenarios with an empty
PATH and HTTP blocked: diagrams, malformed-source recovery, rejected unsafe
links, themes, relocated files, mobile and JavaScript-disabled fallback. The
original stale-artifact failure remains recorded. New pushes supersede the
unfinished earlier runs through the workflow's existing concurrency policy.

## Hosted qualification and merge

The final source `0e399a8` passes [CI 47713940830](https://github.com/mylife-inc/Zellij/actions/runs/47713940830)
on attempt 1: all 38 executable jobs succeed, with one conditional job skipped.
This includes all six native packages, cached runtimes, Homebrew/Scoop/WinGet
lifecycles and the packaged rich file website. The documentation build also
passes its separate PR workflow `47713940813`; production publication is skipped.

The downloaded browser artifact matches GitHub's SHA-256. Its original report
contains 560 expected cases, 177 device-conditional skips, zero unexpected/flaky
results, zero retries and no runner errors. All four delayed-callback cases pass.
The hosted Engine log confirms 567 unit tests, clean dependency audits, all 61
documentation routes, original headings/assets and six hydration/runtime
acceptance cases. The earlier two failing source heads remain in the evidence;
this is not a claim that the entire PR passed on its first qualification.

PR #296 merges as `a471e34`. Its tree is identical to the qualified tree
`75d617850f0e524f92b8aba30bfc835c6165970f`. The merge uses the established
`[skip ci]` convention after exact-source qualification; the evidence-only
follow-up does not alter runtime code or workflow inputs.

The native compositor and historical Chromium readiness causes are still open.
Passing this run cannot retrospectively explain them. The next implementation
phase is [bibliography/styles/fonts](zellij-citation-font-plan-2026-12-06.md);
its isolated native prototype is preparatory, not a released CLI feature.
