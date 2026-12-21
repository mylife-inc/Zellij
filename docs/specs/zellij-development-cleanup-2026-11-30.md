# Development session cleanup — 30 November 2026

Rc.28 source qualification at `57f1d4b`, run `46420123675`, Linux ARM job
`141853205467`, fails the unchanged cached-development acceptance at shutdown.
The CLI exits successfully and releases its port, but one owned temporary
session directory remains. [The original excerpt](evidence/zellij-development-cleanup-2026-11-30.txt)
retains the failing assertion and preceding recovery output.

The previous `TempDir` destructor silently discarded a one-shot recursive
removal error. The original run did not record that error or the remaining
files, so it cannot establish the precise filesystem cause. Process-tree
termination is requested before removal, but requesting termination alone does
not establish that every descendant's OS resources have already settled.

The correction explicitly removes the owned session after stopping its process
tree. Directory-not-empty, permission-denied and would-block failures are
retried at 20 ms intervals for up to two seconds. A missing root counts as already removed; a missing child while the root still
exists remains retryable. Other errors return immediately; persistent failures retain
the session and identify its path in the CLI error. Unwinding uses the same
bounded cleanup and reports a warning. Verified caches and sibling sessions
are outside the removal scope. Existing acceptance deadlines are unchanged.

Three deterministic fault tests cover transient recovery for the retryable error
classes, retained shared cache targets (including directory links on Unix),
already removed output, bounded persistent failure and immediate propagation
of other errors. These test the correction's behavior; they do not prove which
OS error occurred in the original hosted run. Fresh native acceptance must
verify clean shutdown on all six targets.

## Qualified native behavior

Final source `e8cb853`, run `46425609572`, passes all six native package jobs.
Each log confirms cold, offline and quiet cached-development shutdown. The
unchanged Linux ARM session-removal assertion passes after the correction.
This verifies the bounded cleanup behavior without inventing the original
unrecorded OS error.
