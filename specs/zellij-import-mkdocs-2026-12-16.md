# Importing inherited MkDocs sites and local snippets · 16 December 2026

## Findings and correction

The [7 December finding](zellij-import-nested-material-2026-12-07.md) was
reproduced on main `428c3c37`. All six initial CLI regressions failed. A
malformed navigation tree could select extra documents or silently discard
entries. An inherited document directory could produce zero converted pages.
Configured snippet markers survived as text without the requested passages.

Commit `f9753020` resolves the effective MkDocs configuration before selecting
pages. It performs ordered, recursive mapping overlays, replaces lists and
interprets each parent filename from the declaring file. Effective path
settings use the main project. The importer parses Material configuration as
inert YAML, preserving quoted values containing `!!python/`. It never evaluates
environment variables, Python callables, hooks or generator plugins.

Explicit navigation now validates every entry, including children, with
zero-based locations. Missing, null and empty top-level lists still allow
filename discovery. Malformed or missing pages and empty conversions fail
before any output. Labelled website paths are reported for the top menu.
All five MkDocs Markdown suffixes share slug generation, link rewriting and
protection against copying omitted pages as assets. Explicit MDX paths remain
accepted, with no automatic discovery of MDX in a MkDocs folder.

The configured `pymdownx.snippets` expansion runs before Material normalization,
reference handling and MDX escaping, including inside fenced code. It supports
inline and block forms, escaped examples, ordered local bases, `!relative`,
nested includes, named sections, line selections, dedenting and automatic
footers. A page keeps its original metadata. Links and images in fragments
resolve from the page. The report names configured plugins and extensions
without printing their options. Unsupported plugins still require migration.

The [conversion guide](../examples/zellij-docs/content/02-cli/convert.mdx)
has the working project. The implementation follows the source conventions
for [configuration inheritance](https://www.mkdocs.org/user-guide/configuration/#configuration-inheritance),
[paths relative to the current page](https://www.mkdocs.org/user-guide/configuration/#paths-relative-to-the-current-file-or-site)
and [PyMdown Snippets](https://facelessuser.github.io/pymdown-extensions/extensions/snippets/).

### Deliberate limits

- Use a trusted, self-contained UTF-8 source. No external configuration,
  snippet downloads, hidden snippet paths, parent traversal in snippets,
  symlinks or junctions. Configuration parents can use `..` within the project.
- Do not silently skip a missing file, reversed or out-of-bounds range, cycle
  or unclosed selection. Even `check_paths: false` cannot hide omitted text.
  Normal conversion and dry runs apply these checks before writing.
- Up to 32 configuration files and 8 MiB of YAML, 64 navigation groups deep,
  32 nested snippet levels, 10,000 inclusions and 64 KiB of snippet indentation.
  Reading, selection before dedent and expanded output each have a separate
  64 MiB budget. Each snippet and selection is limited to one million lines.
- Conversion captures expanded Markdown at import time. It does not establish
  live synchronization with a source project. Review the report for custom
  routes, generated pages, macros and interactive presentation.

## Verification

PR [#310](https://github.com/mylife-inc/Zellij/pull/310) adds the native
matrix in `28cd9c0d`. Local verification passes 926 Rust tests with five
existing ignored, including 109 converter tests and 11 MkDocs CLI cases.
The symlink test is Unix-only. Formatting, workspace Clippy with warnings
denied, deep strict validation of 61 documentation routes and a fresh
engine install/build with 567 tests pass. The conversion fixture verifies
rendered MDX, search, copyable code and rewritten references and assets across
the six Markdown variants and Sphinx. The MkDocs variant obtains the nested
Material fixture through an inherited extension configuration.

The checked-in workshop tutorial was extracted into a temporary project.
The dry run left the destination absent. The real conversion and deep check
passed. The cached rc.28 renderer built all three file routes offline.
Chromium and WebKit opened the home page directly, searched for the included
paragraph, verified the exact JavaScript example and followed the return link.
Neither browser made an HTTP request or reported a page error.

A separate synthetic comparison with MkDocs 1.6.1 and PyMdown Extensions 10.21
matched nine rendered code samples after removing terminal newlines. These
covered a full CRLF file, disjoint and negative line ranges, omitted start or
end, region dedenting, nested directives, escaping and multiple files in one
block. The same source also exercises an inherited automatic footer. The
reference tools are required only for this comparison.

### Dependency audit

The first [Engine job](https://github.com/mylife-inc/Zellij/actions/runs/49920383705/job/153857112571)
failed the existing dependency audit. Commit `e0a5215f` updates the root
lock to [semver 7.8.6](https://github.com/advisories/GHSA-rfgr-cjwv-66j6) and
[Vite 7.3.8](https://github.com/advisories/GHSA-p4f5-76q4-ffq7) and raises
the engine's Vite development floor. Both root audits and the separate optional
development runtime audit pass with zero findings. The checks remain strict.
The first two source workflows were superseded by later commits. See the
[verification record](evidence/zellij-import-mkdocs-2026-12-16.json) for the
retained local outcomes and log fingerprints.

## Packaged CLI and browser results

The Intel macOS archive from CI passes both the GitHub artifact digest and
the tarball checksum. Its executable converted the tutorial with an empty
PATH and a fresh ZELLIJ_HOME. All seven generated files matched byte for byte,
the original source was unchanged and no cache files appeared. The same
executable passed the full conversion suite with nine static exports using
the cached renderer. The verified browser report contains 564 expected cases,
181 conditional skips, zero retries and zero errors.

## Hosted verification

Source `28cd9c0d7c8ccc6156dbcd8c6d72f4838189bf0b` passes the
[documentation build](https://github.com/mylife-inc/Zellij/actions/runs/49921875829)
and all 38 executable [CI jobs](https://github.com/mylife-inc/Zellij/actions/runs/49921875801)
across two attempts. One conditional WinGet job was skipped. On the first
attempt 37 jobs passed and [the macOS documentation job](https://github.com/mylife-inc/Zellij/actions/runs/49921875801/job/153862775061)
was cancelled before runner acquisition. GitHub reported capacity constraints.
The [targeted retry](https://github.com/mylife-inc/Zellij/actions/runs/49921875801/job/153884178944)
passed on the same source. All 11 MkDocs cases ran on macOS and Linux, with
10 on Windows. The symlink fixture uses Unix APIs.

Extra local Intel checks passed for section authoring, section templates,
the full starter, site templates, portable output, books and preview. The
separate theme scoping check rejected the local environment at its Actions
guard. Its hosted job step passed on all three platforms. The final record
changes cover context and evidence only.

## Follow-up compatibility inventory

The following synthetic sources all returned success on conversion and
`zel check --deep --offline` with this importer. These checks establish valid
converted structure. They cannot establish that every source feature survived.

| Source | Observed output | Follow-up |
| --- | --- | --- |
| VitePress | A standalone Markdown include becomes an MDX comment. A code import remains escaped text. The report warns about manual migration. | Check actual included prose, copyable code, nested paths and missing inputs. |
| Docusaurus | A titled tip still shows `:::tip[Before you start]` and its closer without a page-specific warning. | Convert supported containers, preserve examples, and report presentation changes. |
| Jekyll | A static Liquid include remains escaped with a migration warning. | Separate literal local includes from variable expansion and generated templates. |
| Hugo | A link to a `ref` shortcode retains escaped template syntax and a warning. | Map unambiguous local references and preserve unresolved targets for review. |

These cases remain separate from MkDocs support. No new CLI release is made.
