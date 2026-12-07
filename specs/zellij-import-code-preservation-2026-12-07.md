# Imported quoted code — 7 December 2026

Status: source `068e59fb` is qualified and merged through PR #307.
This is the first focused correction in the ordered importer compatibility
phase, not a claim of complete generator/plugin support.

## Finding and correction

The shared import pipeline recognized fences only after whitespace. A `>`
container prefix hid a fence from both Material normalization and MDX escaping.
Consequently a quoted command such as `run {value} < input` gained literal
backslashes and an HTML entity in its displayed code. A Material attribute list
inside a quoted code example was also removed as though it were prose styling.

The existing CommonMark parser now identifies full fenced-code source spans,
including blockquotes and lists. Both transformations retain those spans
verbatim while preserving their existing plain-fence behavior. Prose still
receives MDX escaping. CRLF inputs retain their existing LF normalization.
The parser also closes an unterminated fence when its surrounding list or
blockquote ends, allowing subsequent prose to receive the required escaping.
Those parsed blocks bypass the legacy fence tracker so it cannot remain active
beyond the container boundary.

Indented Markdown blocks are deliberately not treated as MDX code: a direct
MDX compiler check shows that unescaped braces there can lose displayed text.
Converting indented code into an explicit fence is a separate compatibility
task. Nested Material callouts/lists, collapsible details and interactive tabs
also still need the structural mapping already identified in the roadmap.

## Verification

A focused quoted-command regression fails before the correction. The actual
Mac Intel CI archive from source `57cabc64` also fails the new rendered-code
assertion on its first MkDocs import; the corrected source passes that same
integration suite. All 99
converter tests pass afterward, including nested/long fences, list containers,
CRLF and preservation of prose escaping. Strict converter Clippy and formatting
pass. The real CLI conversion/MDX integration suite verifies rendered copyable
code for MkDocs, Docusaurus, VitePress, Jekyll YAML/TOML and Hugo, alongside the
existing Sphinx coverage. Routes, headings, search, asset bytes and linked-asset
checks continue to pass. All fixtures are synthetic/repository-owned.

Hosted checks were required after this local checkpoint and now pass as recorded
below. No candidate or public runtime is changed by this correction.

The [evidence record](evidence/zellij-import-code-preservation-2026-12-07.json)
retains the native archive identity and local before/after log fingerprints.

## Fresh-install qualification finding

Source `90b311e7` passes 905 local Rust workspace tests (five existing ignored)
and 34 hosted source jobs. Four jobs in run `47770870919` fail during a fresh
npm installation: generated native apps, both Next PDF image architectures and
the CLI's generated Next image. The common failure is `ETARGET` for coupled
`@shikijs` packages at 4.6.1. The engine's caret ranges permit a newer family
than the repository lockfile, which already pins 4.4.1. This is distinct from
the converter regression; the failing run remains part of the record.

The engine now pins `shiki`, `@shikijs/rehype` and `@shikijs/transformers` to the
existing tested 4.4.1 versions. No locked package is upgraded. The actual fresh
app check asserts the installed versions against the repository lock before
checking, building, typechecking and exercising navigation/reload/assets/search.
That complete check passes locally after the pins; hosted qualification of the
corrected source was still required at this checkpoint and is recorded below.

## Hosted qualification

Corrected source `068e59fb204f7a3b314f77ae2ec6b43b67a472e0` passes all 38
executable jobs in run `47775884717` on attempt 1 (one conditional WinGet skip).
This includes all native packages, generated native/container apps, Homebrew,
Scoop, WinGet and direct-file rich website acceptance. The verified browser
artifact has 564 expected cases, 181 conditional skips and zero retries/errors.
Both documentation-validation runs pass. The duplicate run created during base
retargeting was superseded; the earlier four npm failures remain above.

The actual CI Mac Intel archive independently passes the complete conversion/MDX
suite against the six Markdown variants and Sphinx. Its archive is 11,303,975
bytes and both the API artifact digest and packaged checksum are verified.
No new CLI candidate or public runtime is published by this PR.

PR #307 merges record-integrated `f99c2f26c8abbe6100afae92755a88dc6664679e`
as `430c59c7af4f9e5fba6e8a79f7a169c0256c8fe7`, with identical trees
`598d8367523f92577f2f74daa3e6cf240a933017`.
