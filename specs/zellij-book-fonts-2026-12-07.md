# Coordinated book fonts — 7 December 2026

Status: qualified and merged through [PR #305](https://github.com/mylife-inc/Zellij/pull/305).
The immutable `zellij-fonts-v1` font release is published; CLI rc.28 is unchanged
and does not include these new settings. This follows the [feasibility record](zellij-font-feasibility-2026-12-07.md)
and [font-shape correction](zellij-pdf-font-shapes-2026-12-07.md); their original
failures remain part of the record.

## Configuration and delivery

`book.typography.body`, `heading` and `code` coordinate portable/rich book output
and PDF. Optional roles accept `source-serif`, `cormorant`, `plex-sans` and
`plex-mono`. All three editions keep their own layouts. Omitted typography and
an empty mapping preserve the old serialized manifest, content revision and web
output. Existing print-title overrides keep their historical chapter/title
scope; selecting a shared heading role also styles ordinary section headings.
`pdf.style.body-font`, `title-font` and the new `code-font` override shared print
roles without changing web appearance or the manuscript content revision.
The PDF receipt adds `source_sha256` over the exact ordered print inputs.

`zel list fonts` / `zel fonts` reads the embedded immutable catalog, including
original identities and pack sizes; JSON exposes that catalog. Book validation
and PDF `--check` remain network-free. The command layer resolves selected files
before compilation; `zellij-docs` accepts verified bytes and never downloads.
Every rebuild re-resolves configuration. Shared choices bind the pack version
and archive hash into the publication revision.

Packs contain six unchanged original OTF faces (300/400/700, normal/italic) and
the original license. They are separate from executable and PDF-runtime assets.
They live at `$ZELLIJ_HOME/cache/fonts/zellij-fonts-v1/<family>`; default home
remains `~/Dev/config/zellij`. Publication uses the immutable
`mylife-inc/releases` tag `zellij-fonts-v1`; supported CLI retirement must retain
referenced packs. Later font byte changes require new identities, not replacing
these archives. `scripts/fonts/package.py` reproduces the reviewed archives from
pinned upstream ZIPs and rejects different existing output. It also prepares
verified original inputs for native/PDF qualification.

The CLI downloads only selected families, checks the compiled archive identity,
requires the exact regular-file inventory, and verifies every original byte.
Reads recheck cached files. Staging and atomic rename handle concurrent cold
builders; cancellation and interrupted downloads remove temporary data. Corrupt
caches require inspection instead of silent repair. Output preparation remains
transactional. `ZELLIJ_FONT_BASE_URL` accepts HTTPS or loopback HTTP mirrors,
without replacing the embedded hashes. `--offline` never downloads fonts.

Web output copies the original fonts and notices using relative stylesheet
paths. Rich document metadata accepts only the fixed generated stylesheet path,
with the deployment base path applied by the renderer. Custom CSS URLs cannot
be injected through this field. Native PDFs use the same original fonts through
the compiler's existing HarfBuzz renderer; no converter or host font installation
is needed. The Rust executable contains metadata, not the new font binaries.

| Family | Original version | Pack bytes | SHA-256 |
| --- | --- | ---: | --- |
| Source Serif | 4.005R | 716834 | `71ee6cf91b67bcad5b1ae2211baf8b224716036d18a0166e67f82a3f4d641a63` |
| Cormorant | 4.002 | 1069764 | `d92342c93b379dea9b710bbc06fc887a20bf70bc710b1b1559f2e00321cd88b7` |
| IBM Plex Sans | 1.3.6 | 502011 | `5b911c17ab861d283e544c660582fa8e0fac873834796fd0402617f6fcc0d5eb` |
| IBM Plex Mono | 2.5.0 | 374814 | `9db9941ed839a7a8762b17d395e028495518c8ff25931c5f81b50180bebcfd31` |

These level-9 archives are smaller than the earlier level-6 prototypes. The
first attempted reproduction against the old prototype hashes failed correctly;
the decompressed tar inventories were identical. The new catalog intentionally
pins the level-9 identities. All six hosted platforms reproduce those identities.

## Boundaries

Arabic/RTL shared typography is rejected so Amiri remains the default; print
choices without Arabic glyphs are rejected too. Existing en/fr/de/es print
rules remain. Successful Latin specimens do not prove other scripts. Math
continues using Latin Modern Math. System paths, authored TeX, arbitrary fonts,
variable axes and arbitrary OpenType features are not accepted. Real weight and
italic faces are separate from small-cap coverage. Existing missing-glyph and
font-substitution checks still prevent publishing an unsupported PDF.

Generated CI rejects pins earlier than rc.29 for the new settings, including
empty shared typography and disabled PDF overrides. Generation does not claim
a future release exists. No candidate/version bump or provider deployment is
part of this increment. Quickstart, books, listing and shortcuts references
label the feature as development source after rc.28.

## Local evidence and retained failures

- All four actual full-book specimens complete three cached compiler passes.
  Poppler extracts French/German/Spanish text and the six requested styles;
  all six original faces per family are embedded/subset with Unicode maps.
- Mixed Source Serif body, Cormorant headings and Plex Mono code pass, as does
  a Plex Sans print-only body override. Peak reported heaps in these two
  specimens are 390,856,704 bytes. No compiler limit is changed.
- Actual CLI cold acquisition selects only the three requested families. Offline
  reuse works; missing/corrupt fonts preserve the previous site. A print-only
  setting does not trigger a web-build font download or change content revision.
- Moved Unicode-path portable and three-edition rich file exports load their
  actual fonts with correct body/heading/code roles in Chromium and WebKit,
  with no HTTP request or page error. All 16 browser/site/script-mode cases
  pass, including JavaScript disabled. Desktop/phone captures and the mixed
  PDF chapter are visually inspected; no horizontal overflow is detected.
- Five native cache tests cover inventory/hash failures, symlinks, concurrent
  cold publication, truncated transfers and cancellation during a stalled read.
  Configuration tests cover unchanged omission, missing assets, invalid IDs and
  Arabic constraints. CI pin tests preserve existing workflow bytes on failure.
- The initial full Source Serif book failed with Lua's “not enough memory for
  buffer allocation” under the default font renderer. The smaller standalone
  feasibility article had not exposed it. A controlled reordering of font-face
  options completed with reported heaps up to 543,031,296 bytes. Selecting the
  existing HarfBuzz renderer completed with heaps up to 340,262,912 bytes in the
  same specimen. Production uses HarfBuzz and explicit ordered faces; the initial
  failure is retained rather than treated as proof of full-book feasibility.
- The first rich browser fixture incorrectly opened `one/index.html`; generated
  routes intentionally retain `.html`, so the correct path is
  `one.html/index.html`. Only the fixture changed; all eight browser/site cases
  then passed.
- A later listing assertion initially compared the sparse input catalog with
  serialized records without accounting for null/default fields on license
  entries. The fixture now compares the normalized schema; font identities and
  runtime behavior are unchanged.
- An initial cache-test compilation failed because a channel receiver was
  borrowed across threads; transferring ownership fixed the test harness.
- One local concurrent full-suite attempt had four 30-second engine test
  timeouts plus two Rust provider-fixture failures (Cloudflare timeout and a
  GitHub Pages error-message assertion). Original logs are retained locally;
  the engine passes all 567 cases with two workers and unchanged timeouts.
  Rust passes all 899 cases with two test threads (five existing renderer-cache
  cases remain conditional). Typechecks, documentation validation and workflow
  lint pass. This is not a
  causal conclusion about historical browser findings.

The [local evidence](evidence/zellij-book-fonts-local-2026-12-07.json) retains
PDF identities and pass memory measurements without local filesystem paths.

## Hosted Windows finding

At `dd5cc669`, source run `47763503764`, Windows job `146443396481`
failed the new configuration test because `Utf8Path::join` produced a backslash
in the logical output `_zellij/book-fonts\fonts.css`. The existing publication
validator correctly rejected it. Font output keys now use explicit forward
slashes for both CSS and original-file entries; cache/source filesystem paths
still use native joins. The existing failing Windows test is the regression.
The final Windows source and native PDF jobs verify the correction.

The same source run's rich-font fixture (job `146443396275`) checked every
FontFace, including the engine's optional `local('Arial')` / `local('Times New
Roman')` fallback declarations. Those local OS faces are absent on the Linux
runner; they are not the downloaded fonts. The assertion now scopes errors to
the explicitly selected families and still requires every requested real face
to load, correct computed roles, no page errors and zero HTTP requests. The
original failure is retained. Pinned archives reproduced successfully on this
Linux runner before the browser fixture failed.

## Hosted qualification, publication and merge

Source `57cabc6428b214345e192eab859614d755391962` passes all 38 executable jobs in
[source CI 47764174622](https://github.com/mylife-inc/Zellij/actions/runs/47764174622)
(one conditional skip), all nine jobs in
[PDF CI 47764174523](https://github.com/mylife-inc/Zellij/actions/runs/47764174523)
and documentation validation `47764174529`, all on attempt 1. This includes six
native targets, installer lifecycles, original font-pack reproduction, matching
compiler/source packages, real CLI acquisition, offline mixed-font PDF builds,
unsupported-shape preservation and print-override receipt isolation.

The hash-verified browser report has 564 expected cases, 181 conditional skips,
zero retries/unexpected outcomes and no runner errors. Independent inspection of
the actual Windows x64 and ARM64 PDFs confirms all six original embedded/subset
Unicode faces for each of the four families, preserved accented text and no
font substitutions. Linux qpdf and independent container comparisons pass; all
four four-page font specimens have identical normalized text and every page
raster. These are synthetic books, not a claim of universal glyph coverage.

The [immutable original font release](https://github.com/mylife-inc/releases/releases/tag/zellij-fonts-v1)
contains four archives, their checksums, the catalog, README and combined
checksums. All 11 uploaded identities match the reviewed staging files. The
release is marked prerelease and explicitly not latest; it is not a CLI version.
Anonymous requests verify all four archive sizes/hashes. The actual CI Mac Intel
CLI archive (11,303,128 compressed bytes) then downloads selected fonts from the
default public URL and compiles a book with an empty system PATH. Offline reuse
with an unreachable font mirror preserves the exact print-input fingerprint.
A fourth, print-only font is downloaded only when requested; its PDF source hash
changes while the website/content revision remains unchanged. PDF file hashes
may differ across builds because timestamps are not normalized.

Local watch-mode verification also covers a font change, a corrupt cache that
preserves the prior site, recovery after repair/save, and clean SIGINT shutdown.
The [qualification evidence](evidence/zellij-book-fonts-qualification-2026-12-07.json)
retains workflow/job, artifact, release and public-acquisition identities.

PR #305 merges as `39726c28f77ce06e4aad09e0f3aa2b910c096ddd`; tree
`ee0004a5d008e59459f82168ba931846e9694add` exactly matches the qualified source.
Only that identical merge skips duplicate CI. The earlier incomplete/failed
heads remain recorded above; publication does not imply zero bugs.

The default-renderer measurements above also exposed an existing 512 MiB heap
boundary overshoot. A separate real allocation/recovery test reaches
552,861,696 bytes before the correction and 536,870,912 bytes afterward.
[PR #306](https://github.com/mylife-inc/Zellij/pull/306) bounds the glue's own
growth ceiling, without increasing resource limits. It remains a separate
qualification task; the font work's HarfBuzz specimens already stay below the
cap. [PR #307](https://github.com/mylife-inc/Zellij/pull/307) starts the next
importer phase with literal code preservation. No stable release is authorized.
