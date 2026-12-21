# Overflow focus across queued resizes — 6 December 2026

Status: qualified and merged through [PR #299](https://github.com/mylife-inc/Zellij/pull/299).
No candidate or stable release is included; rc.28 remains published.

## Finding and original evidence

BibTeX source qualification at `27f43ceff955d075d2eb7b456b6247c0471798ce`
([CI 47722552214](https://github.com/mylife-inc/Zellij/actions/runs/47722552214))
retains one browser failure followed by a passing retry. The original report
contains 559 expected passes, one flaky result, 177 conditional skips, zero
unexpected final results and zero runner errors. SHA-256 of `browser-results.json`:
`91cb83341861a02bc9702a89a25c13eee33c1214961587c2524bd427d439c20a`.
The report/trace/state archive is `playwright-failure-details`, artifact
`16018840455`. This is not a clean first-attempt browser result.

The Chromium case `restores overflow focus for the final 901px width after two
queued resizes` fails at `header-layout.spec.ts:231`: no navigation control has
focus. Its state snapshot shows a visible, measured 901px navigation containing
More, loaded fonts and focus on BODY. Two native frame callbacks arrive during
the capture, unlike the older retained frame-stall observation. The retry passes. BibTeX does not change
the engine or this test.

Code inspection finds a concrete race: the first layout records a restoration
request and removes the focused control. If another measurement replaces that
layout while BODY is focused, `onOverflowChange` leaves the old request's count
and target intact. The matching-layout guard prevents applying it to the final
layout. A variant can also focus an about-to-be-removed control before commit.

The original trace does not expose the private React request ref, so it does
not by itself prove that this mechanism caused the recorded CI failure. A new
controlled test independently demonstrates the race in both Chromium and WebKit:
hold application frame/timer pairs, commit the first replacement, then let the
new measurement overtake its pending focus callback. Both browsers fail before
the fix with retries disabled and pass afterward.

## Change and scope

Carry an existing restoration intent into each new overflow layout while focus
is on BODY. Calculate its target/count for the new measurement. Existing focusin
and pointer handlers still cancel that intent when the user chooses another
destination. The callback still checks the live request and matching layout;
there is no extra timeout, retry, polling or forced user-focus override.

The test helper can explicitly advance queued work newest-first to exercise the
otherwise timing-dependent ordering. Existing tests retain their original order.
This is separate from native bibliography work and from the two older historical
timing findings. It does not retrospectively establish their causes.

## Verification

- The controlled case fails on the unchanged engine in both desktop browsers,
  then passes in both with the source fix; retries disabled in each run.
- All 567 engine tests and workspace type checking pass.
- All 78 desktop Chromium/WebKit header and drawer cases pass with retries
  disabled, including explicit content/brand/pointer focus, both rapid-resize
  directions, media transitions and paused-render recovery.
- Exact-source CI and merge evidence follow below.


## Source qualification and merge

Source `4d3200b9e6d8a46f2b2c294dd4e74c5b471c8b15` passes all 38 executable
jobs in CI `47724663570`, with one conditional job skipped. The showcase report
has 562 expected passes, zero retries, zero unexpected outcomes, 179 conditional
skips and zero runner errors. Its SHA-256 is
`fa415165e4f157bba7029b8f3cec7f1d79a10c8a9c29f42744d4e2f924d3abc8`.
All six native packages and installer lifecycles pass. Documentation workflow
`47724663495` succeeds with production publication skipped.

The PR was initially based on the BibTeX source `27f43ce`. After PR #298 merged,
its base changed to main `39e8f46`; those bases have identical trees. The tested
head remained `4d3200b`. PR #299 merges as
`d9801b12070c5df60ac4c6f3b95d1afa5cc8ca48`, with tree
`713656c58f2095bd7aff2805ad118b007e813f88`, exactly matching the qualified head.
Only this identical merge skips duplicate CI.

The [machine-readable record](evidence/zellij-overflow-retarget-2026-12-06.json)
retains the original failed attempt, state/trace hashes, controlled local
before/after evidence, final browser report and source job outcomes. Original
historical native/hydration findings remain visible; a clean run is not proof
that all possible browser timing failures have been eliminated.
