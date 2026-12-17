# Search before hydration · 16 December 2026

## Finding

During the public verification of [PR #310](https://github.com/mylife-inc/Zellij/pull/310),
an immediate Chromium click on the home page Search button timed out waiting for
the search field. After the theme toggle reported its interactive state,
Chromium and WebKit both reached the correct new MkDocs heading through search.
That second check established an interactive path. It did not explain the
initial timeout.

A controlled follow-up held eight external Next scripts and clicked the
already visible trigger. In both browsers the first click was lost. A second
click after hydration opened the dialog. The same held-script check timed out
on the unmodified [production build](https://github.com/mylife-inc/Zellij/actions/runs/49933311729)
from merge `048a9ebd`. The server rendered an ordinary button while the only
click listener lived in a SearchModal effect. An action before that listener
was attached had no consumer. The initial timing did not capture the exact
listener state, so the controlled reproduction stands on its own.

## Correction

In [PR #311](https://github.com/mylife-inc/Zellij/pull/311), commit `ce777eb1`
places a small, fixed inline script before the navigation only on search-enabled
sites. It remembers one pending request for this document. Repeated clicks
still mean one open. Escape, Tab, a click elsewhere or toggling the shortcut
can cancel it. No queries, DOM nodes or preferences are saved. The regular
listener takes ownership once, removes the temporary handlers, then opens the
existing accessible dialog on demand. The index and FlexSearch remain lazy.

The same body script runs before the deferred file renderer. This requires
JavaScript and permission to run the inline script. Sites that block inline
scripts retain the ordinary hydrated listener. This addresses early search
intent only. It does not make other controls usable before their scripts load
or change the existing release artifacts.

## Local verification

- The new HTTP check fails on the previous production artifact and passes on
  the rebuilt Next export. It releases the delayed runtime after a real click,
  waits for the dialog, searches for a guide and closes with Escape.
- The offline regression injects a click immediately before the deferred
  runtime in a disposable copy. Chromium and WebKit both focus search, find
  indexed content, honor early cancellation and accept the later shortcut.
  The 16-page direct-file fixture reports no network requests or page errors.
- Ten additional checks per browser on the emitted script cover no intent,
  clicks including nested targets, repeat clicks, Escape, Tab, an outside
  click, Ctrl+K, repeated Ctrl+K, Command+K, re-opening after cancellation
  and one-time cleanup.
- Engine type checking, 568 engine tests, strict validation of 61 documentation
  routes and all six preservation regressions passed. The latter still catch
  missing hydration, changed body text, runtime exceptions and console-only
  errors and accept the two supported hosting variations.

## Windows test environment

The [first workflow](https://github.com/mylife-inc/Zellij/actions/runs/49935201694)
passed the hosted and direct-file checks. Its verified Playwright report
had 564 expected outcomes, 181 conditional skips and zero retries or errors.
The [Windows x64 installer job](https://github.com/mylife-inc/Zellij/actions/runs/49935201694/job/153922893192)
failed during provisioning before any Zel installation. Windows reported
`0x80073D06`. The runner already had App Installer 1.30.320.0 and rejected
the older 1.29.380.0 package.

Commit `a07729b4` pins the test installer and dependency archive to
[Microsoft WinGet 1.30.320](https://github.com/microsoft/winget-cli/releases/tag/v1.30.320).
The provisioning script still checks both published SHA-256 values and the
exact executable version. The lifecycle receipt now reads the executable
version directly. These changes apply only to disposable test runners.
The catalog submission and CLI distribution are unchanged.

## Native installer and browser evidence

On `a07729b4`, the WinGet lifecycle receipts for
[Windows x64](https://github.com/mylife-inc/Zellij/actions/runs/49939790422/job/153940120256)
and [Windows ARM64](https://github.com/mylife-inc/Zellij/actions/runs/49939790422/job/153940120279)
both identify WinGet 1.30.320. Both pass manifest validation, real upgrade,
preservation on checksum failure, native architecture and uninstall checks.

The second browser artifact `17065460805` matched its GitHub SHA-256
`d163cb7f7fac3aec45d49c1a92e1f0214b7b7234f98885bb5319aef7cb73f00a`.
It contains 564 expected outcomes, 181 conditional skips, zero unexpected
cases, zero retries and zero top-level errors. The
[documentation workflow](https://github.com/mylife-inc/Zellij/actions/runs/49939789979)
passed the controlled delay regression on the same source.

All 38 executable jobs in [CI run 49939790422](https://github.com/mylife-inc/Zellij/actions/runs/49939790422)
passed on attempt 1 at `a07729b47a6c3983613056b3c2d5b661c060fe16`, including
packaged direct-file tests. The conditional standalone WinGet binary job was
skipped because the workflow consumed native packages from the same run.
The subsequent context and evidence change leaves all tested sources intact.
