# Cached PDF heap boundary — 7 December 2026

Status: implemented and locally verified; hosted qualification remains required.
No candidate or existing runtime asset is replaced.

## Finding and reproduction

The expanded-font investigation retained a default-renderer specimen reporting
543,031,296 bytes of Wasm memory, above the stated 536,870,912-byte (512 MiB)
limit. The new production font path uses HarfBuzz and stays below the limit, but
that does not resolve the boundary defect in the existing PDF adapter.

The adapter guarded the requested resize and the guest's maximum-size import.
The locked Emscripten glue still used its own larger `getHeapMax()` ceiling when
rounding allocations and reserving extra capacity. A permitted request could
therefore increase actual memory beyond 512 MiB.

The new real-compiler regression allocates one-MiB strings until Lua refuses,
catches the refusal, releases the strings and completes a small PDF. Wasm memory
does not shrink, so the actual allocation remains observable. On source
`57cabc6428b214345e192eab859614d755391962`, it reports **552,861,696 bytes** and
fails the bound assertion. The corrected adapter reports **536,870,912 bytes**
and passes. Both outputs contain the recovery text. These are guest allocations,
not total process RSS measurements.

## Correction and qualification

`pass.mjs` now sets the reviewed glue's own maximum to the existing cap before
instantiating the compiler, retaining the request/import guards and rejecting a
missing hook. Compiler, resources, filesystem/log budgets, JS heap and deadlines
remain unchanged. This adds no font or dependency and grants no new permissions.
The PDF-only distribution review explicitly records the adapter change; only
its source hash and the review note's hash are renewed. All original components,
notices, source correspondence and publication/retention conditions remain.

All twelve isolated compiler regressions pass locally, including existing heap
exhaustion, endless-guest termination/recovery, output preservation and font-shape
rejection. The failed-before and passed-after logs are retained separately.
Two independent format builds and two font-metadata builds reproduce the existing
reviewed hashes exactly. Verification against all original source inputs matches
the renewed distribution inventory. The first local inventory attempt used an
older cache missing `url-3.3.tar.xz` and failed before review; the complete existing
original-source cache passes without substituting or downloading another input.
The [evidence record](evidence/zellij-pdf-heap-boundary-2026-12-07.json) retains the
local proof identities and generation receipts.
The full native/platform, matching-source, format reproduction and PDF comparison
matrix remains required. Passing tests do not establish a hard OS memory quota
or close unrelated historical browser findings.
