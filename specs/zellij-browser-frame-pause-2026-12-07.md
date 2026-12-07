# Browser frame-pause fixture — 7 December 2026

Status: qualified and merged through [PR #302](https://github.com/mylife-inc/Zellij/pull/302). No engine or published runtime changes.

Custom-CSL source `a626835` in [CI 47736665347](https://github.com/mylife-inc/Zellij/actions/runs/47736665347)
records one flaky WebKit test: `retargets overflow focus when a new measurement
overtakes pending restoration`. The first two attempts fail at the intermediate
BODY-focus assertion; the third passes. The report has 561 expected outcomes,
179 skips, one flaky result, zero unexpected outcomes and no runner errors.
Both failed attempts show a visible navigation link already focused at 1600px,
rather than the intended intermediate state where restoration remains queued.
Their original traces/state and hashes are retained in the
[evidence record](evidence/zellij-browser-frame-pause-2026-12-07.json).

The frame-control helper was installed only when a test requested a pause.
An application frame/timer pair already scheduled before that interception was
therefore outside its control. It could measure the new width and enqueue a
restoration callback, which the next explicit batch would run prematurely.
A controlled Chromium/WebKit probe reproduces this escape in the old helper.
The original trace does not expose the earlier callback queue, so it alone does
not establish that exact mechanism as the cause of the recorded CI attempts.

Install the control before navigation, tracking frames and their paired timer
backstops while allowing them to run normally. A later pause cancels the native
routes for pending tasks and retains them for explicit advancement. Each batch
still snapshots its queue: callbacks created by a measurement remain paused
until the next batch. Real resize/media events continue normally.

The existing BODY-focus and final-target assertions remain unchanged. A new
regression schedules a frame/timer pair before pausing, lets its real 100 ms
backstop expire, and checks that measurement and restoration advance in separate
batches. No product timeout, retry setting or navigation behavior changes.

Local validation: the new helper regression passes in Chromium and WebKit;
the original retargeting case passes 40 repetitions with retries disabled;
all 80 desktop Chromium/WebKit header/drawer cases and showcase TypeScript
checking pass. The first expanded run exposed an event-counter setup error
(76 passes/four WebKit failures): installing earlier included the initial
viewport transition. Resetting that counter at the pause preserves its original
meaning and assertions. This fixture finding
is separate from the previously retained historical frame/hydration observations.

## Hosted qualification and merge

Source `a558b075a2f35c76b5b42ed186fc935dbcdc7cd2` passes all 38 executable
jobs in [CI 47739262408](https://github.com/mylife-inc/Zellij/actions/runs/47739262408)
on attempt 1, with one conditional skip. The checksum-verified browser artifact
records 564 expected outcomes, 181 conditional skips, zero flaky or unexpected
outcomes and no runner errors. This records the complete report, not only its
final workflow conclusion.

PR #302 merges as `e9c90eb2718bbc971585ace5bcb35053370fd718`; source and merge
both have tree `74f38b1b8b756d681f47f2b332a37fe4d1df36d7`. The identical merge
skips duplicate CI. Original failed attempts and the bounded reproduction remain
retained above; these passing checks do not prove the cause of unrelated older
native-frame or hydration findings.
