# Overflow focus across queued resizes — 6 December 2026

Status: source fix with controlled before/after verification; broader browser
qualification and merge pending. No candidate or stable release is included.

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
More, loaded fonts and focus on BODY. The retry passes. BibTeX does not change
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
- Exact-source CI results must be recorded before merge.
