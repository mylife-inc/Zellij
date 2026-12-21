# Hydration sequence investigation — 28 November 2026

Status: bounded historical replay complete; all 54 checks pass. The hydration
finding remains open. Product
runtime, public rc.26 distributions, documentation hosting, deadlines and ordinary
CI retry policy are unchanged.

## Question

The 22 November failure occurred in the hosting-comment/CRLF preservation case
at `/cli/dev#what-it-is-for`. The [original diagnostic](evidence/zellij-browser-timing-recurrence-2026-11-22.json)
contains no browser errors, capped pending/aborted fetches and a state-capture
timeout. It cannot establish whether React mounted or whether page scheduling
stalled. The earlier diagnostic combined its DOM read and timer sample; later
capture corrections do not retroactively recover that missing state.

Earlier bounded hydration experiments selected only the two positive integration
cases. The failed ordinary Engine job first ran the normal preservation command,
then all six regressions, including three deliberate browser-error cases before
the two positive cases. This experiment asks whether that preceding browser
workload changes the result on the exact historical source.

## Additional history review

The snapshot covers 110 documentation workflows created since 13 November:
108 ultimately successful and two cancelled. Both retried workflows have a
successful first-attempt build/preservation job and a failed publication job.
The two cancelled builds skip browser preservation. This does not classify the
whole retried workflow as a clean first attempt.

The 18 source CI workflows created since 27 November contain 12 successful
Engine jobs, five cancelled Engine jobs and one failed Engine job. All 12
successful jobs pass both ordinary documentation preservation and all six
regressions. The five cancelled jobs do not execute those browser steps. The
Engine failure occurs in the earlier script-policy tests and skips them too.
This review finds no additional hydration recurrence in that scope; it is not
an exhaustive review of all release, provider or investigation workflows.

Run identities and the selected attempt/step outcomes are retained in the
[machine-readable evidence](evidence/zellij-hydration-sequence-2026-11-28.json).

## Method

Investigation source `8fa236426af8fcbd89b3a3a743a56789331ec03c` checks out historical
`3d3b4260e41be106aac6be3286961d5d979498d0` separately. It rebuilds that source's
engine and documentation using its lockfile, Node 24.22.3 and pinned Chromium.
The historical engine, checker, integration tests and capture function are not
edited. Hash verification covers the checker, tests, capture helper and lockfile.
The build regenerates `examples/zellij-docs/next-env.d.ts`; the retained status
record identifies this type-declaration output, so the complete checkout is not
described as pristine. This is a replay of the browser sequence, not of every preceding
compilation/audit workload or the original runner's hardware.

Each disposable Linux runner interleaves three full and three positive-only
rounds. A full round runs ordinary preservation and all six integration cases;
a short round runs the two positive cases. One runner uses its available CPU
set and the other uses one allowed CPU, with reverse sequence order. Both
sequences share a build and browser installation within their host. The hosts
are distinct: cross-host differences would not establish a CPU-only cause.

Every command retains its exit code, signal, elapsed time and hashed output.
Every round retains its own result; later passes do not replace earlier failures.
The original 15-second readiness, 90-second checker subprocess and 120-second
integration test deadlines remain unchanged. No retry or product intervention
is added. CPU/memory counters omit process arguments and environments. The
probe workflow stays on its investigation branch.

## Results

[Run 46226148629](https://github.com/mylife-inc/Zellij/actions/runs/46226148629)
passes both jobs on attempt 1, without retries. Each profile completes all six
rounds. The positive-only name filter runs exactly its two selected cases and
reports no skipped cases; the full suite runs all six.

| Profile | Ordinary preservation | Positive integration cases | Negative integration cases | Unexpected failures |
| --- | --- | --- | --- | --- |
| Available: four logical CPUs | 3 passed | 12 passed | 12 passed | 0 |
| One selected CPU | 3 passed | 12 passed | 12 passed | 0 |

The 48 integration cases include 24 checks that intentionally inject browser
errors or remove client scripts and require rejection. Those are expected test
inputs, not 24 naturally observed failures. The other 24 integration cases accept
head whitespace or hosting comments. Six additional ordinary full-site checks
bring the total to 54. Both runners identify an AMD EPYC 9V74 model, but remain
separate hosts. No unexpected failure diagnostic is produced.

Both original artifacts (39,648 bytes together) are hash-verified and retained
under [the evidence directory](evidence/hydration-sequence-2026-11-28). Every
command log hash, round result, source identity and historical input hash has
been checked. The archives include the generated type-file status, browser pins
and host counters; their contents cover repository-owned fixtures only.

## Conclusion and next evidence

The full preceding browser workload does not reproduce the hydration timeout in
this bounded comparison. There is no failing control and no basis for attributing
the original failure to those preceding cases, the hosting annotation or CPU
availability. Passing historical source is not evidence of a later product fix.
The original finding remains open, separately from the rc.26 header mitigation.

Further repetitions of these same passing conditions are not a useful next step
without a new hypothesis or a recurrence. On recurrence, inspect the current
failure capture's independently returned DOM state and timestamped request
observations. First distinguish a neutral SSR control from a mounted control
that the visibility query cannot reach, and distinguish those from an
unresponsive document. The old capture cannot supply that distinction after the
fact. Preserve the original failure and assertions before making a runtime
change. No native release, channel update, production publication or retirement
is required for this investigation record.
