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
Clippy. Diagnostic source `ad351d6` compares 16 concurrent full-crate runs per
fixture on each Mac version, then checks fresh Rust copies of the checksum-verified
published rc.28 executable. Its results and fresh source CI remain qualification
requirements. The original child's termination reason remains unestablished.
