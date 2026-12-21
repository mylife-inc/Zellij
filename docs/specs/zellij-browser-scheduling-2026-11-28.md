# Browser scheduling comparison — 28 November 2026

This investigation follows the [historical timing review](zellij-browser-timing-review-2026-11-27.md).
The published CLI remains rc.25. No product behavior, browser dependency,
assertion deadline or normal CI retry policy changes in this experiment.

## Question and method

Does reducing CPU availability reproduce either the Linux WebKit stale overflow
menu with delayed frames or the Chromium documentation hydration timeout?
The two symptoms have separate checks; the experiment does not assume a shared
cause.

The isolated `codex/browser-scheduling-probe` branch at `57fb39f2f6b7ebde6e4b2f5d7885514a53d49d81`
adds only an investigation workflow and harness. It uses current main `8cd1aff`
with the rc.25 focus correction, the locked browser dependencies, Ubuntu runners
and Node 24. The old reproduction's showcase content, navigation measurement
hook and relevant chrome/theme styles are unchanged; the separate navigation
focus correction remains present.

Each browser check runs on a separate runner under three profiles:

- **Available:** inherit the runner's available CPU affinity.
- **One CPU:** the harness and children inherit affinity restricted to the first
  available logical CPU.
- **Contended:** the same single-CPU affinity, shared with one CPU-bound Python
  process at normal scheduling priority.

Builds and browser installation happen before the restriction. Host sampling
records selected CPUs, cumulative CPU ticks, load and CPU-pressure information
every two seconds. The host pressure/load values describe the machine, not only
the restricted process group. They are supporting measurements, not a browser
frame trace. There are no frame overrides or active browser heartbeat loops on
the passing path.

The WebKit check uses two workers, zero retries, 32 distinct contexts and five
narrow/open/Escape/widen cycles in each. The original five-second assertions and
critical Escape-to-resize interval remain unchanged. Failure-only snapshots and
retained traces use the existing diagnostics. Browser processes are reused across
tests until Playwright retires a failed worker.

The Chromium check runs the two existing positive documentation preservation
cases six times each: whitespace and hosting-comment/CRLF annotation. It uses the
actual rebuilt documentation export, original request handling, 15-second
hydration deadline, 90-second subprocess deadline and 120-second test deadline.
Every round has a retained outcome; later rounds do not replace earlier failures.

## Results

[Run 46131796113](https://github.com/mylife-inc/Zellij/actions/runs/46131796113)
reproduces the stale-menu/missing-frame symptom under restricted CPU affinity.
Its six jobs complete on attempt 1. The overall result is failure because both
restricted resize jobs correctly retain failed assertions; these are not retry
passes or a release qualification run.

| CPU profile | WebKit resize cases | Chromium documentation checks |
| --- | --- | --- |
| Available (four logical CPUs) | 32 passed, 0 failed | 12 passed, 0 failed |
| One CPU | 29 passed, 3 failed | 12 passed, 0 failed |
| One CPU plus competitor | 29 passed, 3 failed | 12 passed, 0 failed |

Every resize case has exactly one result at retry zero; none is skipped and there
are no runner errors. The 96 cases request up to 480 cycles, but failed cases
stop early; 480 is not a completed-cycle count. All 36 documentation checks
pass their existing deadlines and preserve the authored routes, headings,
compatibility mappings and assets without captured browser errors.

All six resize failures are the original five-second `More`-count assertion
after widening to 1600 pixels, not a case deadline or focus assertion. Each
immediate snapshot and its follow-up still show only More, visible/focused
status and no captured page errors. DOM evaluation plus the timer sample returns
in 287–331 ms. Five samples contain zero animation callbacks; one contains one
callback but still retains More. The failure traces and snapshots are retained
in the [machine-readable evidence](evidence/zellij-browser-scheduling-2026-11-28.json),
with the exact GitHub artifact SHA-256 values and archives. Captured trace
requests are confined to the repository showcase's loopback server and contain
no authorization or cookie headers.

The selected CPUs average 88.3% non-idle across four CPUs in the normal resize
run, 98.1% on the restricted CPU and 100% with a competitor. This percentage
includes all work on those CPUs, not only the browser. Process-driver warnings
also occur in the passing control and do not establish a native cause.

This is new evidence that restricted scheduling can reproduce the resize
symptom. It does not identify the native rendering failure or prove the same
CPU conditions existed in the historical CI failures. The hydration timeout
remains unreproduced in this experiment.

## Trigger reduction

An additional bounded comparison at `f4cf635fd14420c7211542ac6b49b9024bd6ec02`
uses the one-CPU profile with five arms: unchanged showcase; only Escape's native
default cancelled; showcase CSS transitions/animations/filters disabled; a
small DOM-only navigation fixture with effects; and that fixture without effects.
The DOM fixture uses the pure item-fitting calculation but no React, Next.js,
Zellij navigation component or application focus hook. Each arm requests 32
cases and five cycles per case with the same assertion deadlines.

[Run 46132460136](https://github.com/mylife-inc/Zellij/actions/runs/46132460136)
passes all five arms: 32 cases each, 160 cases / 800 cycles total, zero retries,
failures, skips or runner errors. Because the unchanged one-CPU control also
passes, this run provides **no differential evidence** that Escape cancellation
or removal of effects prevents the failure. Neither the DOM-only fixture nor the
full-site comparisons establish a necessary rendering trigger. The symptom
remains intermittent even under restricted affinity. All five original artifacts
are hash-verified and retained with the evidence.

## Native scheduling capture

A focused comparison at `b1f96438956b0526e59f5b1a32c07a581d6707da` keeps the unchanged showcase, two workers,
original assertions and zero retries. It requests 64 cases per restricted profile
(one CPU, and one CPU plus competitor). Its host sampler also records numeric
CPU counters, process state and wait channel for native WebKit/MiniBrowser
processes. Arguments and environments are excluded. These measurements can help
distinguish expensive rendering from idle native processes while frames stop;
they are not native stack traces and sampling can itself affect timing.

[Run 46132933692](https://github.com/mylife-inc/Zellij/actions/runs/46132933692)
again reproduces the stale-menu assertion: each profile passes 61 cases and fails
three, with zero retries, skips or runner errors. All six snapshots initially
show only More at 1600 pixels. Four samples record no animation callback and
two record one; one of the latter recovers all five menu entries during capture.
The twelve failures across the two scheduling runs are retained, including this
late recovery. Passing subsequent cases do not erase them.

The native sampler matched process names and captured **MiniBrowser only**:
the rendering subprocesses did not match that filter. UI-process polling with
little CPU activity therefore cannot establish idle rendering or identify a
native deadlock. The retained evidence explicitly preserves this diagnostic
limitation.

The follow-up at `52fa2b06eab1b430b35828ab014417fcb778b1cd` matches executable basenames as well as process names,
excludes arguments/environments, and requires captured web-process coverage.
[Run 46133839279](https://github.com/mylife-inc/Zellij/actions/runs/46133839279)
passes the coverage check and captures `MiniBrowser`, `WPENetworkProcess` and
`WPEWebProcess`. The one-CPU arm passes 31 cases and fails one; the contended arm
passes 30 and fails two. These are again five-second stale-menu assertions,
with no retries, skips, runner errors or captured page errors. The two contended
failure samples record no animation callback; the one-CPU sample records one.

Both concurrent web processes advance their CPU counters during each failure
window. Over pairs of samples strictly within the five seconds before capture,
they use approximately 45–50% of one CPU each in the one-CPU failure, and
26–38% each in the two contended failures. The main-thread wait channel often
shows polling, but that does not mean the process's other threads are idle.
This is evidence of continuing native work, not an identified deadlock or a
specific expensive rendering function. The sampler does not bind a native PID
or stack to the failing page, so it must not assign one process's work to a
particular page. Both concurrent web processes are retained in the evidence.

In total these bounded runs retain **15 stale-menu/frame-delay failures** on
current source. The next diagnostic target is the native work consuming CPU
during the delay: thread-level profiles/stacks and precise page/process
attribution. A browser update or product change would still require comparison
against the failing condition; neither a timeout increase nor passing repetitions
would establish a correction. The separate hydration timeout remains unresolved.

## Native thread profiles

[Run 46192993526](https://github.com/mylife-inc/Zellij/actions/runs/46192993526)
at `77add55da7dc823e8c9f39310a1fbe7519d3a45a` adds per-thread CPU counters to the
two-second host samples and native stack capture after a failed assertion and
its DOM/timer sample. It keeps the original sequence, five-second assertions,
32 cases per arm and zero retries. The paired arm uses two workers on one CPU;
the isolated arm uses one worker sharing one CPU with a CPU-bound competitor.

The paired arm passes 30 cases and fails two original stale-More assertions.
The isolated arm passes all 32 cases. Neither arm has skips or runner errors.
The two failures retain More after capture, report no page errors, and record
zero and one animation callbacks respectively. The passing isolated arm changes
both browser concurrency and competing work; it does not prove that two browser
processes are necessary for a failure.

The thread counters locate the active work more precisely:

| Failure | Sample interval before capture | Compositor CPU use | Main-thread CPU use |
| --- | --- | --- | --- |
| Sequence 1 | 2.041 s | 49.00% and 48.51% of one CPU, in the two web processes | 0.49% each |
| Sequence 3 | 2.069 s | 37.70% in the web process present in both samples | 0.48% in that process |

These are deltas between samples inside the five seconds before capture, not
averages over the complete assertion. Newly started threads without two samples
are excluded. The Linux thread name is truncated to `eadedCompositor`.

GDB captures all four targeted processes successfully. One hot compositor stack
is in LLVM live-interval/register-allocation and MCJIT code generation. The
other three compositor stacks are in Mesa EGL/Gallium memory clear/copy paths.
Three main-thread stacks are polling. This identifies graphics/compositor work
in the observed processes; it does not identify a Zellij calculation or prove
continuous execution in any single function during the preceding interval.
Mesa documents LLVMpipe as a software rasterizer using LLVM runtime code
generation ([driver documentation](https://docs.mesa3d.org/drivers/llvmpipe.html)).
That is consistent with the stack, but this first run did not record the selected
driver independently.

This first debugger version attaches to both live web processes after a failure;
it cannot assign either native PID to the failing page. Each attachment pauses
its target for approximately two to three seconds. The second failure's
five-second pre-capture interval starts after both first attachments finish, so
those pauses do not directly overlap that interval. Timing perturbation remains
a limitation, including effects on the other worker. There are no core dumps,
argument values, local variables or environment dumps. Full source/report
identities, original artifact ZIPs, snapshots, counters and stacks are retained
in the [compositor evidence](evidence/zellij-browser-compositor-2026-11-28.json).

## Page ownership and graphics comparison

The follow-up at `b8286d66384238a9f25327d1263cea71ae5256b6` records the failing
Playwright worker PID, follows native parent-process relationships, and requires
exactly one descendant `WPEWebProcess` before attaching. Ambiguous ownership
causes a diagnostic error without attachment. It also records graphics package
versions and EGL information before the test. The comparison selects either the
default graphics path or `LIBGL_ALWAYS_SOFTWARE=true GALLIUM_DRIVER=softpipe`,
which Mesa documents as a software-renderer selection
([environment variables](https://docs.mesa3d.org/envvars.html#gallium-driver)).
Both arms retain two workers, one CPU, 32 cases and the original assertions.

In [run 46193991262](https://github.com/mylife-inc/Zellij/actions/runs/46193991262),
the default arm passes 30 cases and fails two stale-More assertions. Both
ownership checks and native captures succeed, binding workers 5425/5426 to
web processes 5501/5502. Both state samples retain More and record no animation
callback or page error. The matching compositor threads each consume 47.41% of
one CPU over the first failure's 2.046-second sample interval. Main threads
consume 0.49% each. The second interval shows 45.60% per compositor.

The hot compositor PCs fall in anonymous executable mappings with no symbols
and unreliable backtraces. They establish neither a named shader nor a specific
native function. Both main-thread stacks are polling. The EGL probe reports
LLVMpipe, LLVM 21.1.8 and Mesa 26.0.8-1ubuntu0.3 for the default environment;
this is an independent EGL probe, not a query of the browser's own GL context.
The first capture overlaps the tail of the other worker's failure interval.
It does not attach to that other worker, but debugger CPU contention remains a
possible perturbation and the second failure is not an independent control.

The Softpipe arm passes all 32 cases / 160 cycles with no retries, skips,
runner errors or captured page errors. Its independent EGL probe reports
Softpipe. The run takes 597.95 seconds, compared with 217.93 seconds for the
default arm, which stops two cases early. This is not a throughput benchmark
or a recommendation to change the normal CI driver. It shows a useful bounded
contrast with the default renderer; the earlier all-passing control still
prevents treating any single passing batch as a reliable correction.

The pinned WebKit source gives a plausible mechanism for responsive JavaScript
with delayed rendering. Playwright 1.62.1 names WebKit base
`343e13bf22dca9d0ec227801419aab0f9001a32f`; its coordinated `LayerTreeHost`
defers rendering updates while waiting for compositor completion, then schedules
pending updates when completion arrives. This is **an inference consistent with
the samples**, not a measured value of that internal wait flag or proof of the
historical failures' cause. See the
[pinned source](https://github.com/WebKit/WebKit/blob/343e13bf22dca9d0ec227801419aab0f9001a32f/Source/WebKit/WebProcess/WebPage/CoordinatedGraphics/LayerTreeHost.cpp)
and [Playwright's base revision](https://github.com/microsoft/playwright/blob/v1.62.1/browser_patches/webkit/UPSTREAM_CONFIG.sh).

## Trace-frame comparison and current conclusion

Because the compositor captures include graphics memory copies and compilation,
the next comparison isolates screenshot-frame recording. Source
`13b274fe8aeb483921e1898bb51e5493df979437` changes only the investigation config
to select trace screenshots on or off. Both arms keep DOM/network tracing,
default graphics, two workers, one CPU, the same 32 cases, original assertions
and worker-scoped failure capture. Neither changes product code.

[Run 46194583007](https://github.com/mylife-inc/Zellij/actions/runs/46194583007)
passes 31 cases and fails one with default screenshot recording; the arm without
screenshot frames passes all 32 cases / 160 cycles. Neither has retries, skips,
runner errors or captured page errors. Durations are 213.36 and 129.92 seconds
respectively; the failed default case stops early, so these are run durations,
not a controlled rendering-throughput measure.

The default failure is again stale More after widening, with responsive DOM/timer
capture and no sampled animation callback. Its worker 5427 owns web process
5502. The matching compositor thread uses 32.59% of one CPU over a 4.111-second
sample interval before capture, compared with 0.24% for the main thread. The
native stack now identifies LLVM's `ReassociatePass::getRank` on that **failing
page's compositor**, while the main thread is polling. Attachment succeeds and
there is no earlier debugger capture in this arm. This removes the first run's
page-attribution ambiguity for the observed LLVM optimization work.

Across the three new profiling runs, 187 cases pass and five fail, bringing the
retained scheduling investigation to **20 stale-menu/frame-delay failures**.
All six new original artifacts are SHA-256 verified and retained. Their five
failure traces contain loopback showcase requests without authorization or
cookie headers. The engine, CLI and showcase content match current main;
the investigation branch diverges only in diagnostics and prior record files.

The evidence narrows the active work to native compositing and, in an attributed
failure, LLVM optimization. Both alternate runs pass while their controls fail,
but each arm uses a separate runner and the failure is intermittent. Disabling
trace screenshots changes observation overhead; selecting Softpipe changes the
rendering backend. Neither establishes a portable product fix or proves the
same condition in the original CI failures. Normal CI retains its renderer,
screenshots, deadlines and retry policy. The separate Chromium hydration finding
has no new reproduction in these WebKit-only runs and remains open.

The next reduction should identify which rendered content/shader and capture
interaction produce the expensive compiler work, using a failing control and
measured frame progress. A reduced fixture must reproduce before it can justify
an upstream report or a product optimization. No external report has been sent.

## Compiler and header-filter comparison

The retained host records expose an additional limitation in the earlier
cross-runner comparisons: `threads-paired`, `compositor-default` and
`trace-frames-default` ran on AMD EPYC 7763 processors. Their passing comparison
arms ran on EPYC 9V74 or 9V45 processors. CPU model is therefore another possible
confound, alongside runner load and intermittent reproduction; those contrasts
must not be treated as causal proof.

The header provides a concrete content hypothesis. In
`engine/packages/zellij/src/chrome/nav-bar-client.tsx`, opening a menu makes a
transparent landing-page header solid. Closing it restores transparency. The
header CSS interpolates `backdrop-filter` over 200 ms; Cupertino's solid header
uses `saturate(180%) blur(20px)`. Intermediate filter values might require
additional graphics compilation or rendering. This is a hypothesis, not an
identified expensive shader. The mega panel itself is opaque.

Source `bec1f823f99b0aad2e0b4ca7426da8decf104cde` runs three independent-runner
arms in [run 46204924716](https://github.com/mylife-inc/Zellij/actions/runs/46204924716).
Each keeps two workers, one CPU, 32 distinct cases, five requested cycles per
case, screenshot tracing, zero retries and the original assertions/deadlines.
All three runners report EPYC 9V74. The engine, CLI and showcase content match
the main record baseline `95a387f`.

| Arm | Pass | Fail | Intervention |
| --- | ---: | ---: | --- |
| Default | 31 | 1 | Normal rendering |
| Compiler `nopt` requested | 32 | 0 | Requests `GALLIVM_PERF=nopt` |
| Header backdrop disabled | 32 | 0 | Overrides only the header's backdrop filter |

The default failure retains More after widening to 1600 pixels. DOM/timer
capture completes in 322 ms with no animation callback or page error. Numeric
ancestry binds worker 5296 through launcher 5319 and UI process 5330 to web
process 5379. Its compositor thread 5410 consumes 33.57% of one CPU over the
2.025-second pre-capture interval. The sampled PC lies in an anonymous executable
mapping and has no reliable symbolic unwind; this sample cannot identify its
shader or function. The main thread is polling. There is no earlier debugger
attachment in this arm.

All arms request `GALLIVM_DEBUG=perf`, but **none emits compiler timing lines**.
Do not interpret that absence as zero compilation. Inspection of upstream
[Mesa 26.0.8 source](https://archive.mesa3d.org/mesa-26.0.8.tar.xz)
(`caf1c0061a68e88dfa74967a7e780c0e85d65b6c4e334cd69095a5dc54ad78bc`)
shows the flag and `nopt` parser in `lp_bld_init_common.c` are available in release
builds, but the timing output calls `debug_printf`, which is a no-op without
`MESA_DEBUG` in `src/util/u_debug.h`. The hosted Ubuntu package's exact build
configuration and the browser subprocess's received environment have not been
measured. These runs establish neither per-shader timing nor direct confirmation
of the selected compiler optimization path.

The header override is injected **after** navigation and font readiness, before
resize cycles. It does not remove initial-render work. Separate hosts and the
small, intermittent failure count still prevent calling either passing arm a
fix.

## Same-host filter comparison

Source `405259f5c140111822b8cb28c10c68c4d0879085` adds sequential arms to
[run 46205369022](https://github.com/mylife-inc/Zellij/actions/runs/46205369022).
Each runner executes five arms of 16 cases, with controls first and last and
reversed intervention order between runners. Every arm starts a new Playwright
invocation and initially empty, distinct `MESA_SHADER_CACHE_DIR` path. This
controls host identity and requested disk-cache location, not all OS caches or
runner-load effects; the cache's actual use was not measured in this run.
Assertions, screenshots, two workers, one CPU and zero retries remain unchanged.

| Arm | Forward: Intel Xeon Platinum 8573C | Reverse: AMD EPYC 9V74 |
| --- | ---: | ---: |
| Default before | 15 pass / 1 fail | 15 pass / 1 fail |
| Compiler `nopt` requested | 16 pass / 0 fail | 16 pass / 0 fail |
| Header filter interpolation removed | 16 pass / 0 fail | 16 pass / 0 fail |
| Header backdrop disabled | 16 pass / 0 fail | 16 pass / 0 fail |
| Default after | 15 pass / 1 fail | 16 pass / 0 fail |

The interpolation arm overrides only the header's `transition-property`, keeping
transform, background-color and border-color transitions. The final solid
backdrop filter remains. Both CSS interventions are injected after navigation
and font readiness, so initial rendering is unchanged. Table rows align the
arms for comparison; the reverse runner executes the three middle arms in the
opposite order.

All three failures are stale-More assertions. Two state samples contain no
animation callback; the forward final control records one callback during its
sample. Scoped native captures succeed. The forward first control attributes
39.88% compositor CPU over 4.062 seconds to web process 5595 / thread 5615; its
stack names LLVM `TargetLowering::SimplifyDemandedBits`. The other two hot
compositor captures are in Mesa/anonymous executable code without sufficient
symbols to identify a shader. These are isolated samples after the failure,
not continuous profiles or proof of one shared expensive function.

The forward runner's two failing controls strengthen the evidence for reducing
filter animation cost. The reverse final control passes, reinforcing that the
symptom is intermittent. All 160 cases have one result at retry zero, no skipped
cases, runner errors or captured page errors. Together with the preceding batch,
these runs add **four failures in 256 cases** (252 pass), bringing retained
scheduling failures to **24**. Five original artifacts and their SHA-256
identities are retained in
[the compiler evidence](evidence/zellij-browser-compiler-2026-11-28.json).
Their four failure traces contain only loopback showcase requests, with no
authorization or cookie headers.

The candidate change `af1ecfabde10627b4da3baa8909fe7f15c2f0c2e` removes only
`backdrop-filter` from the product header's transition list. It preserves the
solid/transparent styles and other transitions. A separate compiled-build
comparison is required before accepting that change: injected test CSS is not
the shipping renderer, and these bounded results do not establish that all
historical failures have the same cause. Rc.25 remains the published candidate.

## Compiled candidate qualification

Probe source `2c32d385d08a2217116137cb6ceb513c59c6a96c` compares independently
built Next outputs from the baseline stylesheet at `95a387f` and candidate
`af1ecfa`, after verifying that this is the only product source difference.
Each arm restores its build at the same application path, starts fresh browser
processes and uses an initially empty Mesa cache. It injects no header override
and sets no compiler/driver override. The same 32 cases, two workers, one CPU,
screenshots and zero-retry assertion policy apply to each arm.

The first setup attempt,
[46206453806](https://github.com/mylife-inc/Zellij/actions/runs/46206453806),
stops before any browser case: copying the moved build follows relative Next
dependency symlinks that are temporarily unresolved. Probe correction `2c32d38`
preserves the links and restores them at their original location. A local
synthetic copy/move check verifies the restored target. This attempt contributes
no browser result or product failure to the counts below.

[Run 46206683867](https://github.com/mylife-inc/Zellij/actions/runs/46206683867)
then completes all six arms:

| Host and execution order | Pass | Fail |
| --- | ---: | ---: |
| Intel Xeon Platinum 8573C: baseline before | 31 | 1 |
| Intel: candidate | 32 | 0 |
| Intel: baseline after | 32 | 0 |
| AMD EPYC 9V45: candidate before | 32 | 0 |
| AMD: baseline | 32 | 0 |
| AMD: candidate after | 32 | 0 |

The candidate passes **96 cases / 480 requested resize cycles**. The controls
pass 95 and fail one; all 192 cases have one result at retry zero, with no skips,
runner errors or captured page errors. The failing baseline again retains More
after widening. The passing final control and all-passing AMD comparison confirm
that the failure remains intermittent. The source intervention is a bounded
mitigation supported by the earlier filter ablation and this compiled comparison,
not proof that every historical occurrence has this cause.

Every arm writes its separate cache. Candidate arms leave 80 files, while
baseline arms leave 124–129 files. Those are cache-file counts, not measured
shader compilations or a timing benchmark; failed cases can stop early. The
record includes both stylesheet hashes, per-arm cache paths/counts, CPU models,
reports and original artifacts. Across these three successful diagnostic runs,
**443 of 448 cases pass and five fail**, bringing the retained scheduling total
to **25 failures**. Seven original artifacts are retained in the compiler evidence.

Local candidate acceptance also passes the engine build and normal/export
showcase builds. The focused navigation suite passes 133 cases, with 95 existing
device-conditional skips and zero retries, failures or runner errors. The rich
file export visits all 16 routes in Chromium and WebKit with no page/request
errors or HTTP requests. The product change requires normal PR CI before merge;
it is not included in published rc.25. The Chromium hydration finding has no
new reproduction or correction in this work.

## Boundaries

This is a bounded scheduling experiment, not a reconstruction of every process
running during the original failures. The earlier profiles use separate hosted
runners; later comparisons run several arms on each host. CPU affinity and
contention are deliberate perturbations, while build/run noise is not fully
controlled. The current source contains the independently proven
focus correction; this experiment must not reclassify that correction as the
historical missing-frame or hydration root cause.

No live provider deployment, external catalog change or distribution retirement
is part of this work. The probe workflow stays on its investigation branch.
