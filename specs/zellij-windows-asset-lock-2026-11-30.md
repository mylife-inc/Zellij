# Windows asset-directory recovery — 30 November 2026

The rc.27 release fails Windows x64 cached development in run `46414144399`,
job `141835427473`, source `cde887b`. While the browser test removes the authored
assets directory, Node reports `EPERM` renaming the served directory into its
staging backup. `watchPreparation` sets `attempted` before preparing and then
suppresses the unchanged snapshot after failure. An externally released lock
cannot trigger recovery; another authored edit is required. The test times out
waiting for the removed image to stop being served. See the
[unaltered failure lines](evidence/zellij-windows-asset-lock-2026-11-30.txt).

The actual lock holder and duration in that hosted failure are not known.
The stale-attempt mechanism is independently reproduced: four new unit scenarios
fail before the correction and all six pass afterward. They exercise the real
asset synchronizer with denied directory renames, retain the previous assets,
manifest and revision while locked, release the denial without an authored
edit, and require automatic recovery. They also cover persistent-lock shutdown
and refusal to retry Linux permission errors or Windows disk-full errors.

The correction resets only the failed-attempt marker for Windows `EPERM`,
`EACCES` and `EBUSY`. Later polling/debounce cycles retry the pending edit.
Preparation remains serial; identical errors are logged once. The applied
snapshot and reload marker advance only after successful preparation. Invalid
content and other I/O errors still wait for an authored change. Cancellation
continues to stop the polling loop. No error is converted into a successful build.

The Windows acceptance fixture additionally holds a real deny-delete handle on
the served directory, proves a one-shot rename is rejected, checks preserved
output, then releases the handle and requires recovery without another edit.
It runs in native Windows x64 packaging alongside cached browser acceptance.
Its hosted result is required before this change is considered qualified.

Local focused verification passes 25 tests and engine typechecking. Full source,
real Windows and release qualification remain pending. Rc.27 stays an immutable
failed candidate, with no native release pages; its partial versioned images
are retained. Rc.28 packages this correction with the prior flat-folder watch
fix. This does not close the separate historical browser timing findings.

The initial retry draft (`3f59a84`) used fixed messages in its unit fault.
Review identified that native rename errors contain a fresh staging-directory
name on each retry. Replacing that mock with native-shaped path/destination
messages makes four cases fail at warning deduplication. The correction ignores
only generated asset-staging names for comparison and still reports the original
error. Initial draft CI/PDF/docs runs were cancelled for this source correction;
only fresh qualification of the corrected head establishes acceptance.

The first hosted fixture attempt (`46420123675` / `141853205485`) passes the
existing prepared-file checks, then fails before opening a directory handle:
Node cannot execute the unbundled engine graph's extensionless ESM imports.
The fixture now bundles its watch entry with the same dependency boundary as
the CLI. This fixture import error is separate from the original product lock
recovery defect; it does not constitute successful real-handle acceptance.

The corrected import reaches the handle assertion on `d89d46b` in run
`46422966911`, job `141863372588`, but the metadata-only directory handle does
not prevent a rename. This is another fixture failure, before recovery testing.
The fixture now requests `GENERIC_READ` while still excluding `FILE_SHARE_DELETE`,
following [Microsoft's CreateFile documentation](https://learn.microsoft.com/en-us/windows/win32/api/fileapi/nf-fileapi-createfilew).
A dedicated Windows preparation job gates native compilation in both source and
release workflows; the equivalent late package-step invocation is removed.
The real denial assertion remains mandatory, and this gate must pass before
any native package is qualified.

## Real-handle acceptance

Source `e8cb853` passes dedicated Windows job `141871808071` in run
`46425609572`. The [original success lines](evidence/zellij-windows-lock-acceptance-2026-11-30.txt)
confirm file and directory one-shot rename denial, preserved output while held,
and recovery after release without another edit. The fixture additionally
checks unchanged manifest/revision during denial, duplicate-error suppression
and removal of temporary stages. Full native/release qualification is separate.
