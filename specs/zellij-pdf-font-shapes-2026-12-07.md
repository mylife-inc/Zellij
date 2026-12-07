# PDF font-shape preservation — 7 December 2026

Status: implemented and locally verified; hosted qualification pending. No new
candidate or font pack is published.

## Finding

The expanded-font prototype exposed small-cap substitution in Plex fonts. A
follow-up check of the actual CSL qualification artifacts found the same defect
in all three default-font citation PDFs: Latin Modern Roman reports an undefined
small-cap shape, then substitutes ordinary letters. A separately generated
sans-serif book reproduces it too. Text extraction, qpdf and embedded-font checks
pass despite losing that requested formatting. The earlier acceptance assertions
therefore did not establish small-cap fidelity.

The [evidence record](evidence/zellij-pdf-font-shapes-2026-12-07.json) retains the
original source/run/artifact identities, PDF/log hashes and warnings. This is an
additional finding after PR #301; its passing checks are not erased or described
as having caught it.

## Correction

The CLI finalization path and cached compiler adapter now reject individual
font-shape substitution warnings as well as the final substitution summary. The error asks for a compatible font and identifies the
existing Libertinus option for Latin small capitals. Failure happens before
output publication; no web/PDF replacement occurs. Existing successful builds
without substituted shapes retain their settings and typography.

The synthetic citation styles use `pdf.style.body-font: libertinus`. Its fonts
are already included, with real small capitals; no download or host installation
is added. PDF checks now inspect the log as well as text and embedded fonts.
A negative real-toolchain case selects the incompatible default serif and checks
rejection. Container acceptance also verifies preservation of the prior page,
PDF and receipt. The cached native-platform matrix checks that no partial PDF
is published. Quickstart and the books reference explain the required font
compatibility and preserve the distinction from Arabic/Amiri print.

## Local evidence

All 11 PDF CLI integration tests and strict workspace Clippy pass. The first
expanded mock run needed the two cleanup-count assertions adjusted for its new
failure case; that intermediate result is recorded. Real offline author–date,
note and numeric PDFs pass with no shape substitution, preserved text and
embedded/subset/Unicode fonts. The incompatible sans case fails explicitly and
leaves no output directory. The final author–date bibliography was inspected:

![Libertinus bibliography with real small capitals](evidence/zellij-csl-small-capitals-2026-12-07.png)

Local qpdf is absent; the hosted suites retain mandatory qpdf and independent
native-versus-cached comparisons. Hosted source and PDF outcomes will be appended
after qualification. Broader font download/configuration work remains next.

The first hosted PDF run (`47743111951`, source `15334eb5`) correctly rejects a
stale adapter distribution-review fingerprint after the `probe.mjs` change.
The bounded input comparison confirms that only this validation file changed;
the renewed review records its scope and retains all existing licensing/source
conditions. It does not replace the full source-correspondence gate or authorize
new font/compiler inputs. The initial failed run remains part of the record.

A follow-up formatting regression also shows that accepted CSL light-weight text
reaches web output but was omitted from TeX. The failing test is retained in the
local before log; the PDF adapter now explicitly requests the light series.
Its missing-face substitution is rejected by the same finalization guard, rather
than silently rendering ordinary weight. Native adapter and real cached-compiler
negative cases cover this path. Oblique input, checked separately, is already
rejected by the upstream CSL reader and is not claimed as supported.

A further six-face prototype finds that italic small-cap substitution emits
individual `LaTeX Font Warning: Font shape` diagnostics without the final summary.
The original summary-only guard therefore still accepted that PDF. Its source,
PDF/log hashes and six warnings are retained in the evidence record. Both guards
and the independent PDF assertion now reject individual warnings too. A native
CLI regression fails before and passes after, preserving the prior output. A real
compiler regression declares a synthetic family mapped to bundled Latin Modern
faces with the combined shape deliberately omitted; it verifies an individual
warning, absence of the summary and rejection without publishing a partial PDF.
An initial version used repository Libertinus fixtures; it was changed to bundled
resources so the packaged test also works outside the full checkout. The original
real Source Serif/Cormorant reproduction remains retained. No external font files
are added to runtime or test distributions. This does not claim support for
every combination of shapes in every font.
