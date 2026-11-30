# Runtime probe fixture — 30 November 2026

Release-resumption qualification at `98ae477`, run `46507017600`, first loses
two Mac jobs before runner assignment. Attempt 3 obtains a macOS 26.7.2 ARM
runner and fails an actual test: `the_os_resolves_executables_and_reports_missing_files`
expects `Ready` but observes `Failed` when launching a copied Rust test executable.
The other 26 engine tests pass. The
[original failure](evidence/zellij-runtime-probe-2026-11-30.txt) remains retained.
This is distinct from the earlier infrastructure cancellations.

The original probe redirects child stderr to null and reports only a status
category, so that run does not identify the child's exit code, signal or reason
for termination. Local Intel Mac execution passes. Diagnostic source `95c3de8`,
[run 46530712536](https://github.com/mylife-inc/Zellij/actions/runs/46530712536),
exposes child status and loader/signature inspection on a separate branch.
The isolated original fixture passes on both macOS 15 ARM and macOS 26 ARM;
both copies exit zero, pass signature verification and link system libraries.
Those passing observations do not explain the original failure.

## Fixture correction

The test's contract is OS executable resolution, including Windows' omitted
`.exe` extension, missing-file detection and Unix executable permissions.
Its Unix fixture now uses a minimal `#!/bin/sh` program that exits successfully,
with explicit executable permissions. It exercises the same probe and retains
the same `Ready`, `Missing` and `Unavailable` assertions and five-second deadlines.
Windows continues to use a native `.exe` copy and invocation without the suffix.
Timeout, failure-status and captured-output tests continue to execute their
original native child processes.

This removes relocation of the Rust test harness from the Unix resolution test.
Production probing, runtime selection and CLI behavior are unchanged; the
diagnostic branch's stderr/status logging is not part of the correction.
No CLI version bump follows from this test-only change.

Local verification passes all 27 engine tests, formatting and warnings-denied
Clippy. The correction is source `1fe44b8`. Full source
[CI 46532521217](https://github.com/mylife-inc/Zellij/actions/runs/46532521217)
passes all 38 executable jobs on attempt 1, including macOS 26 portable tests,
all six native packages and installer lifecycle checks. Its browser report has
556 expected cases, 173 conditional skips, zero retries and zero runner errors.
PR #291 merges as `54c11d5`, with a tree identical to that qualified source.

## Bounded comparison

Diagnostic source `ad351d6`,
[run 46532050823](https://github.com/mylife-inc/Zellij/actions/runs/46532050823),
passes both jobs on attempt 1. Each host first runs the complete engine crate
16 times with the original copied fixture, then 16 times with the minimal Unix
fixture. Tests within each crate run retain their normal concurrency, assertions
and deadlines. The two fixture groups run sequentially on the same host.

| Platform | Original fixture: complete crate runs | Minimal fixture: complete crate runs | Fresh copies of released rc.28 |
| --- | --- | --- | --- |
| macOS 15 ARM | 16 passed | 16 passed | 16 launched successfully |
| macOS 26 ARM | 16 passed | 16 passed | 16 launched successfully |

Each complete crate run passes all 27 ordinary tests; the additional diagnostic
release-copy test is ignored there and invoked explicitly after installing the
checksum-verified public executable. It uses Rust `std::fs::copy` for each fresh
released copy. The original artifacts are hash-verified and retained in
[the evidence directory](evidence/runtime-probe-2026-11-30), with job identities,
counts and hashes in [the compact record](evidence/zellij-runtime-probe-fixture-2026-11-30.json).
These logs cover only synthetic fixtures and the public Zellij binary.

The comparison does not reproduce the original failure and therefore does not
establish a root cause or demonstrate a failing original control. The correction
isolates the resolution test's intended contract; it is not a demonstrated fix
for the original child's unexplained termination. No runtime instrumentation,
runner-label change, deadline increase or retry policy ships from the diagnostic
branch. Future recurrences require their own original child-status evidence;
repeating these same passing conditions would not resolve the missing cause.
