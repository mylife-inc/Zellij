# Coordinated book fonts — 7 December 2026

Status: implementation and local qualification in progress. Not merged or in
published rc.28. The immutable `zellij-fonts-v1` release has not yet been
published. The source/native PDF matrix must pass before this increment is
accepted. This follows the [feasibility record](zellij-font-feasibility-2026-12-07.md)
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
remains `~/Dev/config/zellij`. Proposed publication is the immutable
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
pins the level-9 identities. Cross-platform reproduction remains a hosted gate.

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
Hosted verification of the correction remains required.

The same source run's rich-font fixture (job `146443396275`) checked every
FontFace, including the engine's optional `local('Arial')` / `local('Times New
Roman')` fallback declarations. Those local OS faces are absent on the Linux
runner; they are not the downloaded fonts. The assertion now scopes errors to
the explicitly selected families and still requires every requested real face
to load, correct computed roles, no page errors and zero HTTP requests. The
original failure is retained. Pinned archives reproduced successfully on this
Linux runner before the browser fixture failed.

## Required qualification before acceptance

Complete source checks and native Windows/macOS/Linux runs, actual installed
CLI mixed-font PDF/receipt checks, independent container/cached PDF comparison,
responsive/no-script visual inspection, immutable font publication and an
anonymous download/reuse check. Record the source/merge identities and final
workflow outcomes here. No zero-bug claim follows from passing this matrix.
