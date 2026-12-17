# Imported shared content and callouts · 17 December 2026

The [16 December inventory](zellij-import-mkdocs-2026-12-16.md#follow-up-compatibility-inventory)
identified pages that passed conversion and validation while losing content
or displaying generator syntax. The [conversion guide](../examples/zellij-docs/content/02-cli/convert.mdx)
includes two synthetic tutorials for the updated development build.
The published `zel` candidate remains `v0.2.0-rc.28`.

## Shared content

Four new regression tests failed on `8c9b7eaf` alongside ten passing cases.
[PR #312](https://github.com/mylife-inc/Zellij/pull/312) at `6e2f4cc3` expands
selected pages before page emission, link resolution and asset collection.

- An include resolves from the file containing that directive, or from
  `srcDir` for `@/`. Whole Markdown inputs lose their front matter.
  A region is selected before the optional inclusive one-based line range.
  Include comments expand even inside fences. The original page owns its
  metadata, navigation, links, assets and code snippet base.
- Standalone code imports run once after expansion. The generated fence
  protects literal braces, commands, links and nested examples. Selected code
  regions remove nested markers of the same family and dedent. Line highlights,
  a language override and a title use Zellij fence features. The report
  identifies presentation options for review. Diagram and math languages
  become plain text to preserve literal code.
- Inputs must be regular UTF-8 text within the source root. Hidden paths,
  dependencies, symlinks and junctions are excluded. Missing inputs and
  malformed selections stop normal and dry runs before destination creation.
  Limits include 32 nested includes, 10,000 reads, 64 MiB of cumulative
  input, one million lines per selection, 100,000 highlights per block
  and 1,024 characters per generated fence. There is no live synchronization.

## Callouts

Three additional CLI regressions failed before
[PR #313](https://github.com/mylife-inc/Zellij/pull/313). Commit `5073700d`
converts admonitions on selected Markdown and MDX pages before the shared
renderer and URL pass. It recognizes five standard types and four legacy
aliases. A shared parser cursor protects literal code and comments.

- Standard containers become nested Zellij `Callout` components. Plain titles
  are encoded as quoted attributes. Formatted titles become the first
  paragraph so links and emphasis survive. IDs become fragment targets.
  The report records CSS class loss, title placement and unsupported types.
- Use standalone markers with wider outer containers, matching closers and
  a maximum of 32 levels. Bad nesting, duplicate IDs and malformed standard
  openers report the file and line before writing. Custom containers,
  list or quote markers, JSX components and plugin styling need manual review.
- The initial workspace lint after extracting shared code found a method
  newer than the declared compiler minimum. The commit uses the older API.

## Verification

The [Zellij test record](evidence/zellij-import-includes-callouts-2026-12-17.json)
captures both revisions, results and log digests. The two local workspace
runs passed 933 and 939 tests respectively, each with five existing ignored
tests. The final run includes 114 converter tests, 15 shared-content CLI
cases and 12 metadata CLI cases. Formatting, lint with warnings denied and
deep strict validation of 61 documentation routes passed. The conversion
suite also checked actual MDX and exported HTML, search text, highlights,
nested callouts, copyable commands, rewritten links and asset policies.

The guide examples were extracted into temporary synthetic projects. Dry
runs left destinations absent. Both real conversions, deep checks and
three-route offline builds passed with the cached rc.28 renderer. Two
browsers opened the generated files directly with HTTP blocked. Both
searched for included text, followed links and checked the highlighted
example or nested warning and fragment target. No page errors or network
attempts occurred.

Nine synthetic rendered code blocks matched the reference output after
trimming terminal newlines. Cases included CRLF files, open ranges, a
region plus range, nested Markdown with front matter, nested code regions
and literal examples. The [CI archive](https://github.com/mylife-inc/Zellij/actions/runs/50087023464/artifacts/17134382231)
and inner package matched their checksums. The extracted binary ran from
a temporary directory with an empty `PATH`. All three dry runs, byte
comparisons and deep offline checks passed. The source trees and installed
CLI remained unchanged.

Both documentation builds passed. Each browser artifact matched its advertised
digest and contained 564 expected cases with 181 conditional skips, no
unexpected outcomes, no retries and no errors.

The first ARM desktop documentation jobs in [#312](https://github.com/mylife-inc/Zellij/actions/runs/50085072667/job/154415786782)
and [#313](https://github.com/mylife-inc/Zellij/actions/runs/50087023464/job/154422770503)
were cancelled before runner acquisition. Neither ran any steps.
The [standalone file job](https://github.com/mylife-inc/Zellij/actions/runs/50085072667/job/154447871892)
for #312 reached the 15-minute limit during system dependency downloads.
The [retry](https://github.com/mylife-inc/Zellij/actions/runs/50085072667/job/154458320450)
passed on the same commit. No timeout or assertion was relaxed.

The [combined run](https://github.com/mylife-inc/Zellij/actions/runs/50087023464)
on `5073700d` passed all 38 executable jobs across two attempts. The
[documentation retry](https://github.com/mylife-inc/Zellij/actions/runs/50087023464/job/154453064473)
passed without source changes. All 12 metadata cases ran on each platform.
Two of the 15 shared-content tests require Unix symlink APIs. The other
13 passed on all three platforms. One conditional job was skipped.

The [shared content run](https://github.com/mylife-inc/Zellij/actions/runs/50085072667)
passed all 38 executable jobs across two attempts, including the
[documentation retry](https://github.com/mylife-inc/Zellij/actions/runs/50085072667/job/154458315484).
One conditional job was skipped. Merge `705047bc` has the same tree as
`6e2f4cc3`. The final additions to the combined revision cover only project
context, the roadmap and verification records.
