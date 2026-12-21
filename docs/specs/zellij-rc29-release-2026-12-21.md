# Zellij CLI 0.2.0-rc.29 · 21 December 2026

[Tagged source](https://github.com/mylife-inc/Zellij/tree/v0.2.0-rc.29) ·
[Release](https://github.com/mylife-inc/Zellij/releases/tag/v0.2.0-rc.29) ·
[Mirror](https://github.com/mylife-inc/releases/releases/tag/zellij-v0.2.0-rc.29) ·
[Source checks](evidence/zellij-rc29-source-2026-12-21.json) ·
[Distribution checks](evidence/zellij-rc29-release-2026-12-21.json)

## Scope

The [release notes](releases/v0.2.0-rc.29.md) cover single-document
compilation, compact sections, reporting errors at authored locations,
themes, book typography and references, and conversion improvements.
The [homepage](../zellij-docs/content/sections/home) uses the same responsive
hero and showcase layouts available to authors. Its artwork ships with the
documentation. It adds no download to a new project.

## Source qualification

[PR #315](https://github.com/mylife-inc/Zellij/pull/315) merged as `20fe8109`
with the same tree as `30b6a088`. The release command passed type checking,
720 engine tests, schema comparison, Rust formatting, Clippy and 953 Rust
tests with five skips. Both dependency audits passed. The browser report
contained 567 expected results, 185 conditional skips and no retries, flaky
outcomes, unexpected results or runner errors.

The [source run](https://github.com/mylife-inc/Zellij/actions/runs/50860601469)
passed all 38 applicable jobs. The first three attempts to run macOS portable
documentation checks ended before acquiring a runner. The fourth ran the job
successfully without source changes. All six packaged CLI checks covered
offline generation, HTTP builds, preservation after failure, damaged caches
and 12 cancelled acquisitions per platform. All nine [PDF checks](https://github.com/mylife-inc/Zellij/actions/runs/50860601413)
passed.

Keep the following earlier failures in view.

- Ubuntu WebKit timed out on an equation link in a book with JavaScript
  disabled. `2568369c` checks page and font readiness at each crossing.
  The final Ubuntu test passed. The original stall was not reproduced locally.
- A Windows source archive request timed out on an earlier commit. The
  later source verification and tagged download both passed.
- An earlier Intel Mac watched PDF preview hit its 120-second deadline.
  The final source run took 59 seconds with the same limit. The reason
  for the timing difference remains unproven.

## Publication and upgrades

The [tagged workflow](https://github.com/mylife-inc/Zellij/actions/runs/50880770887)
passed 56 jobs on attempt one, including 18 public download jobs. One conditional
job was skipped. All four image variants were published for both Linux
architectures. Both release inventories contain 58 assets, 1,543,638,370 bytes
each, with matching lengths and digests. The 31 archive checksums agree with
both inventories. The installer files match the tag, and regenerating
the two package recipes reproduces both downloads.

The two repositories passed independent installation on an Intel Mac.
A standalone installation upgraded from rc.28. With an empty executable
search path, the Quickstart example produced identical HTML via `zel html`
and `zel compile`. The two PDF outputs rendered identically. Their creation
times and document identifiers differed. The product-launch starter passed
a build, strict offline validation and an offline rebuild.

| Channel | Recipe review | Real upgrades from rc.28 |
| --- | --- | --- |
| Homebrew | [4 jobs](https://github.com/mylife-inc/homebrew-tap/pull/4) | [4 jobs](https://github.com/mylife-inc/homebrew-tap/actions/runs/50892128242) |
| Scoop | [4 jobs](https://github.com/mylife-inc/scoop-bucket/pull/4) | [4 jobs](https://github.com/mylife-inc/scoop-bucket/actions/runs/50892409208) |

Every upgrade job log confirms both executable versions. The Scoop workflow
uses the tagged checkout and resolves scripts from `engine/scripts/`.
The WinGet lifecycle tests ran separately from public catalog review.

## Guides

[PR #316](https://github.com/mylife-inc/Zellij/pull/316) passed 38 source
checks and a documentation build. The tree of `c94744b3` matches `d341f461`.
The deployment uses a clean checkout. Local export checks preserved 46
original routes, 59 additions, 282 heading IDs, 82 compatibility mappings
and 29 original images. The offline homepage passed Chromium and WebKit
checks across all 19 themes at widths of 320, 390, 768 and 1440 pixels.

The [production workflow](https://github.com/mylife-inc/Zellij/actions/runs/50898668907)
verified the deployment at [zellij.shebka.net](https://zellij.shebka.net/).
The hash-checked publication receipt identifies source `c94744b3` and
deployment `6b29953d9db52f77704bd407`. Chromium and WebKit loaded the
live light and dark artwork, selected a theme, followed the gallery
link and opened Quickstart, compilation, books and compact sections
without browser errors. Both release pages link to this exact documentation
commit. The tag and release asset IDs and digests stayed unchanged.

Provider checks, external catalog review, retirement of previous
distributions and a decision on 1.0 remain separate.
