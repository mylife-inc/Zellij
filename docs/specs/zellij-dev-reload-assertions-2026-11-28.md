# Image assertions during development reloads — 28 November 2026

Main CI [46210562815](https://github.com/mylife-inc/Zellij/actions/runs/46210562815)
on `36856f52c5f067354aea65f02f2224cabcd4d726` fails Windows x64 job
[141183322768](https://github.com/mylife-inc/Zellij/actions/runs/46210562815/job/141183322768)
in **Cached Next development with an empty system PATH**. Its preceding cold,
offline, edit/recovery, cancellation and shutdown checks pass. The image-only
browser loop fails at `scripts/check-dev-site.mjs:157` with:

```text
locator.evaluate: Execution context was destroyed, most likely because of a navigation
at Promise.all.expect.poll.timeout (.../scripts/check-dev-site.mjs:157:64)
```

The loop deliberately changes an SVG and requires the open page to reload.
Its `expect.poll` callback evaluates an image property in a document that can
be replaced during evaluation. Callback rejection aborts the poll instead of
waiting for the image in the new document. This failure is distinct from the
historical header rendering and documentation hydration findings.

Use Playwright's `toHaveJSProperty('naturalWidth', expected)` locator assertion
for all five image-dimension checks. Its locator is re-resolved across navigation.
The expected widths, 30-second image-loop deadline, default deadlines elsewhere,
concurrent HTTP 200 checks, invalid-edit navigation counts and browser-error
assertions remain unchanged. No catch-all suppression or test retry is added.

A local synthetic Chromium/WebKit probe holds the original evaluation across
a real navigation: both original polls reject with the recorded exception.
The replacement survives three consecutive navigations and reaches the exact
expected width; an intentionally incorrect final width still fails. This proves
the failure mechanism, not its natural frequency. The ordinary wrapper/browser
acceptance and the full native platform jobs must independently qualify the
candidate before release. Local ordinary wrapper acceptance now passes both
Chromium and WebKit, including reloads, search, image updates, invalid-edit
recovery and all 13 theme fonts. The original failed run is not erased by later
checks.

Fixing commit `46ebb84` (PR #277, merge `9a4c47e`) passes all 37 fresh source CI
jobs in `46212296471`. Windows x64 job `141188892918` passes real cached browser
acceptance with no system tools, including all four image-only edits, invalid-edit
recovery and clean shutdown. A separate Intel Mac run with public rc.25 packages
also passes the corrected harness with an empty PATH. These results qualify the
assertion correction; the prior main failure remains recorded above.
