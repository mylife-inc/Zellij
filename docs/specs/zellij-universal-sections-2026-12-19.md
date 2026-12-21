# Universal sections · Authoring agreement and advanced presets

19 December 2026 · Design for work before 1.0. **rc.28 cannot build this
syntax.** See the [development guide](../../docs/zellij-docs/content/03-sections/authoring.mdx)
for the implemented subset. The examples below include future proposals.
Keep unimplemented forms out of the released reference.

Development builds support the original twelve catalog patterns in rich guides and
prose, including the local table, choices, bars and facts example below.
Use the [interactive guide](../../docs/zellij-docs/content/03-sections/interactive.mdx)
for validated, copyable source with actual media paths. Design sketches
in this file use illustrative filenames. The film and caption directives
take local assets/ paths. The development CLI also has a single-document
compiler. Portable projects, whole books and further acceptance work
still precede release.

## 20 December · Scroll-driven page patterns

The [immersive guide](../../docs/zellij-docs/content/03-sections/immersive.mdx)
and [complete Markdown page](../../docs/tests/page-studies/immersive.md) add five
patterns to the original 26. Their implementation uses the shared Markdown
catalog and the same registry for rich sites and standalone files.

| Opening | Content contract | Enhanced reading |
| --- | --- | --- |
| `story reveal` | One labelled cover and at least one subheading | A reading sheet moves over the pinned cover. |
| `story portal` | One title and still. An optional local film requires captions and a transcript link. | The frame expands on entry. A film seeks in either direction as the title fades. |
| `story exploded` | Two to twelve registered transparent layers | Top-to-bottom separation follows progress. |
| `story sequence` | Two to 24 subheadings with one labelled image each | The next image fades in as its caption enters. |
| `gallery editorial` | Two to 24 illustrated entries with a caption or action | Wide panels place the captions below the pictures. |

Scroll distance never changes playback through timers. The system motion
preference, explicit motion and pin settings, forced colors, print and
layout constraints take precedence. Readers can switch an individual
story to its linear version. Source-order rendering preserves chart and
media alternatives in the single-document print path. Existing PDF image
format restrictions still apply.

## 20 December · Product page patterns

The [product page guide](../../docs/zellij-docs/content/03-sections/products.mdx)
adds fourteen patterns. The original twelve and these fourteen all have
working examples. The five other usable openings are `section`, `hero`,
`hero glow`, `grid` and `selector`. The
[shared catalog](../../engine/packages/zellij/src/content/markdown-presets.json)
supplies the actual settings for each name.

| Page content | Inherited openings | Authoring rule |
| --- | --- | --- |
| Announcement, campaign and split opener | `section ribbon`, `hero billboard`, `hero split` | Put the title, links and illustration in reading order. The split takes a single image. |
| Product and support grids | `grid promos`, `grid metrics`, `grid specs`, `grid directory` | Use headings or explicit cells. Override column count locally. |
| Illustrated shortcuts and model lineup | `gallery shortcuts`, `gallery lineup` | Use an action on each shortcut. Give all products a group to enable filtering. |
| Expandable cards and story panels | `gallery features`, `gallery cinema` | Start each detail with `::more`. Cinema uses one image per panel. Playback starts only on request. |
| Companion products and questions | `selector pairs`, `section faq` | One illustration follows the selected answer in pairs. FAQ items open independently. |
| Source notes and conditions | `section notes` | Use a compact list in source order. |

A direct link to a nested heading opens the relevant panel after hydration.
A link to a filtered-out card clears the filter. Without scripts, the page
keeps every answer and detail in the document. Print and single-file PDF
use the reading order. The slideshow respects reduced motion and a local
`motion=none` setting. No section fetches product data or requires an
external commerce service.

This catalog tracks reusable page patterns. New interactions should be
checked against it as reference pages evolve. Live pricing, checkout,
augmented reality and arbitrary real-time 3D scenes remain separate from
these content presets. The turntable uses ordered images.

## What is settled

- A writer can start with an empty section, use a preset, or inherit a
  preset with a few local changes. Sophisticated interactions need the same
  short path as a hero. They must also be expressible with the underlying
  layout, content, appearance and behavior features.
- Support colon and at-sign blocks in Markdown and MDX. Support component
  tags in MDX without imports for the built-ins. Each form describes the
  same section. Ordinary Markdown remains valid.
- Ship the advanced patterns as **inheritable presets**. Each one needs
  working, copyable examples and an override walkthrough in the Zellij
  documentation. A screenshot or a one-off custom component is insufficient.
- Preserve the existing YAML model. A shorter YAML spelling is planned
  after single-document compilation. Keep ordinary YAML syntax.

The names, settings and advanced examples below are design proposals. Use
the examples as acceptance cases when deciding the exact vocabulary.

## What the writer sees

```md
::: hero glow
::title reveal=none
## A quiet introduction

::actions [Explore :: #sound]
:::
```

The preset supplies the composition. The variant supplies a glow. Only the
title reveal changes. An author who wants to choose everything can write
the same kind of layout from scratch.

```md
::: section
::layout stack align=center
::appearance background=glow
::behavior motion=none

## A quiet introduction

::actions [Explore](#sound)
:::
```

1. Open with the preset and optional variant or a plain `section`. Keep
   settings above the body. Read them as layout, appearance, then behavior.
   Their order does not determine precedence.
2. Use Markdown headings, prose, lists, tables, links and media. A local
   `::title` changes the next heading only. A complete nested section owns
   its directives. Close the innermost block first and keep one form per tree.
3. Use `[label :: target]` and `![description :: file]` alongside ordinary links
   and images. The separator requires whitespace on both sides. Respect
   escapes, fenced and inline code, standard link destinations, references
   and literal text. Send both spellings through the same link and asset
   checks. No shorthand inside a code example or an MDX expression.
4. Close with `:::`, `@end` or the matching tag. Parse only registered
   forms at block boundaries. Preserve pre-existing directives, literal
   mentions, code and imported components. Diagnose ambiguity at the
   original line and column. Never evaluate arbitrary author expressions
   to obtain a section setting.

### Grid placement

In automatic mode the first heading labels the collection. Each heading
one level deeper starts an item. Content stays with that item until the
next peer. Nested sections own their headings. In explicit mode the first
item begins with `::cell`. Thereafter only `::cell` or `::row` starts another
item. A row marker starts its first cell. It never creates a blank row.

```md
::: grid columns=3
## Field notes

::cell span=2
### Recording outdoors
Wind and distance.

::cell
### In the studio

::row
### At home
:::
```

Place cells in source order. Wrap a cell intact if it does not fit. Never
backfill an earlier gap. Reject a span wider than the authored grid, then
clamp valid spans as the container narrows. Reading, focus, phone and print
order stay logical even when the layout changes.

## How a preset stays connected

Today [the CLI preset generator](../../engine/packages/zellij/src/cli/section-presets.ts)
expands templates once into ordinary YAML. Continue supporting those
snapshots and explicit YAML edits. Never reinterpret an existing section
as a reference based on its resemblance to a preset.

Markdown and MDX references retain the preset name, variant, overrides and content
in the source. Resolve at **build time** against the project's versioned
catalog. A preset change takes effect on the next build using that change.
A previously exported site remains self-contained. No remote lookup or
client-side preset download is required.

- Resolve theme defaults, base preset, variant, then explicit local settings.
  Keep color roles linked to the active theme unless overridden. Omitted
  means inherit. Explicit `none` disables a supported effect. Removing an
  override restores inheritance.
- Override individual properties. Replace ordered content as a unit unless
  a named slot is explicitly addressed. Never merge by array index. Keep
  stable identifiers independent of translated labels.
- Reject missing names, incompatible settings, duplicate keys, cycles and
  oversized expansions. Validate the expanded tree against the same content,
  heading, link, media and nesting rules as direct compositions.
- Accessibility preferences and output constraints take priority. Rebuilding
  must never be necessary to respect reduced motion or a theme change.

## How to handle complex sections

The current [choice schema](../../engine/packages/zellij/src/sections/choice-schema.ts)
supports independent choices with one image per item. The
[story schema](../../engine/packages/zellij/src/sections/story-schema.ts) supports
ordered scenes and video. The [composition schema](../../engine/packages/zellij/src/sections/compose-schema.ts)
bounds the tree. Preserve those contracts for authored content. The new
capabilities below require implementation, including their fallback output.

| Capability | Required behavior |
| --- | --- |
| Multiple views | A choice can update a group of images, captions, facts and actions together. Each image has a role and descriptive text. |
| Related choices | Named controls read a local, validated dataset. A selection can narrow the choices available in another control. Only existing combinations can be selected. |
| Placement | Named slots or numbered views can occupy multiple tracks. Require rectangular areas, valid references and a readable single-column order. |
| Stages and layers | An ordered step can control a caption, image layers and a bounded media interval. Provide a usable step-by-step version. Never capture native scrolling. |
| Detail views | A trigger refers to an existing panel. Provide keyboard navigation, close and focus return, and a readable inline version. |
| Comparison | Preserve raw values, units, precision, baseline, footnotes and provenance. Provide a real data table even when showing a chart. |

Keep state scoped to the nearest section, including repeated instances of
one preset. Use explicit local names when sharing a choice between children.
Allow selection, lookup and bounded progress. Disallow arbitrary scripts,
global selectors, network expressions and circular dependencies. Validate
each binding and target at build time. When a pattern cannot be expressed
without special page code, identify the missing shared capability and add a
test before calling that pattern supported.

## Advanced preset catalog

The examples use fictional content and illustrative local paths. Supply real
repository-owned media with the guide. The short forms below illustrate
defaults. Each override should change one aspect while preserving the rest.

### 1. Benchmark with dependent choices

```md
::: benchmark unit=fps
## Rendering speed

| Size | Scene | Studio | Air | Mini |
| --- | --- | --- | --- | --- |
| 13″ | City | 108 | 72 | 54 |
| 13″ | Forest | 83 | 62 | 44 |
| 15″ | City | 120 | 90 | 68 |
| 15″ | Forest | 102 | 79 | 58 |
:::
```

The first two columns drive the controls. Later columns are named series.
Keep the second choice if available after a change to the first. Otherwise
choose the first available value in source order and announce the change.
A missing pair means unavailable. A zero is a measurement. Reject duplicate
pairs, incomplete values and invalid numbers. Keep a common zero-based
scale across rows for this bar chart. Keep the full table for print.

Insert `::title color=gradient` above the heading. The following openings
and closings use the same heading and table as the example with that override.

| Form | Opening | Override | Closing |
| --- | --- | --- | --- |
| Markdown or MDX | `::: benchmark unit=fps` | `::title color=gradient` | `:::` |
| Markdown or MDX | `@benchmark unit=fps` | `@title color=gradient` | `@end` |
| MDX | `<Benchmark unit="fps">` | `<Title color="gradient" />` | `</Benchmark>` |

A writer going beyond the preset could bind the same table explicitly.
This proposed expansion is the test for reuse. The visible table supplies
the data once. The final line adds a facts panel that follows the chart.

```md
::: section
::layout stack
::behavior select=one

## Rendering speed

::data id=runs
| Size | Scene | Studio | Air | Mini |
| --- | --- | --- | --- | --- |
| 13″ | City | 108 | 72 | 54 |
| 13″ | Forest | 83 | 62 | 44 |
| 15″ | City | 120 | 90 | 68 |
| 15″ | Forest | 102 | 79 | 58 |

::choices from=runs keys="Size,Scene" id=run
::bars from=runs selected=run unit=fps scale=shared
::facts from=runs selected=run fields="Studio,Air,Mini" unit=fps
:::
```

Acceptance includes a second chart or facts panel bound to the same row,
a second independent instance, an incomplete matrix, all-zero data, labels
with punctuation, translated text, baseline notes and a narrow container.
No data may disappear from search, print or the static reading version.

### 2. Multiple views per finish

```md
::: selector finishes
## Choose a finish

### Clay
::swatch color=#b96a48
![Clay top :: clay/top.webp]
![Clay side :: clay/side.webp]
![Clay cable :: clay/cable.webp]

### Ink
::swatch color=#26304c
![Ink top :: ink/top.webp]
![Ink side :: ink/side.webp]
![Ink cable :: ink/cable.webp]
:::
```

Each choice replaces all three views and their descriptions together.
Override with `::views areas="2 1 / 3 1"` before the heading to make the
first image tall on the right. A missing required view is an authoring
error. Test four finishes, three views each, text labels and narrow layouts.

### 3. Camera or lens stops

```md
::: selector stops
## Focus and depth

### ƒ/1.8
![Soft distant trees :: near.webp]
The nearest flower stands out.

### ƒ/4
![Detailed tree line :: far.webp]
More of the garden comes into focus.
:::
```

Moving between stops changes the image, caption and active label as one
operation. Offer arrow keys and direct selection. Override with
`::behavior controls=tabs` to replace the stepped control. Compare at least
four stops in tests. Print the labelled frames in order.

### 4. Upgrade summary

```md
::: compare upgrade
## Moving to Studio

### From Pocket
- 4 more hours of playback
- Two extra inputs
[How we measured :: #method]

### From Air
- 2 more hours of playback
- One extra input
[How we measured :: #method]
:::
```

An earlier model selects a whole set of authored differences and notes.
Override the default picker with `::behavior controls=tabs`. Keep each
claim with its method. Never infer numerical improvements from prose.

### 5. Configurable comparison columns

```md
::: compare models
## Compare recorders

### Hardware

| Feature | Pocket | Air | Studio |
| --- | --- | --- | --- |
| Inputs | 1 | 2 | 3 |
| Storage | 8 GB | 16 GB | 64 GB |

### Power

| Feature | Pocket | Air | Studio |
| --- | --- | --- | --- |
| Playback | 8 h | 10 h | 12 h |
:::
```

Select two distinct columns by default. Set `columns=3` on the opening
line to compare three. Keep row headings, grouped labels, links and
footnotes associated with the correct model. Check that every group has
the same models. Preserve all columns for static reading, splitting wide
tables into labelled groups for print.

### 6. Highlights with media and detail panels

```md
::: gallery highlights
## A closer look

### A quieter room
![A lined studio :: room.webp]
::film src=room.mp4 captions=room.vtt
[Transcript :: #room-transcript]

### A clearer signal
![The input dial :: dial.webp]
::actions [See the inputs :: #inputs]
:::
```

Start paused, allow next and previous, and retain touch, keyboard and
button controls. Override the surrounding surface with
`::appearance surface=soft`. An opened film must be dismissible with
focus restored, and only one clip may play at a time. Preserve the poster,
caption and transcript link in the reading version.

### 7. Labelled hotspots

```md
::: image hotspots
## A tour of the controls
![Front control panel :: panel.webp]

### Level
::point x=24% y=38%
Turn the dial to set input gain.

### Monitor
::point x=74% y=62%
Listen before recording.
:::
```

Coordinates use the uncropped image. Preserve alignment as it resizes.
Override with `::behavior details=inline` to replace a popover with inline
details. Include a labelled list independent of pointer precision. Check
edges, collisions, zoom, Escape and focus return.

### 8. Layered scroll narrative

```md
::: story layers
## Inside the recorder

### The shell
![Case exterior :: case.webp]

### The board
::layer over=previous effect=fade
![Board aligned with the case :: board.webp]
The shield separates power and signal.
:::
```

Pin the media only while it helps the reading order. The second layer
uses the previous frame as its background. Override with
`::behavior pin=none`. Verify reverse scroll, resize, skipped stages,
slow media and direct fragment navigation. Keep a static composite or
labelled still per step when motion is disabled.

### 9. Scrubbed film with chapters

```md
::: story film
::film src=build.mp4 captions=build.vtt
## Assembly
[Transcript :: #assembly-transcript]

### Fit the board
::clip start=0 end=4
![Board in place :: fit.webp]

### Close the shell
::clip start=4 end=9
![Case closed :: closed.webp]
:::
```

Map progress to ordered, bounded intervals. Override with
`::behavior playback=manual`. Reject reversed, overlapping or out-of-range
intervals. Use the individual posters and text when playback, precise
seeking, scroll enhancement or JavaScript is unavailable. Preserve captions
and provide the transcript independently of playback.

### 10. Before and after

```md
::: compare wipe
## Restore the recording
![Original waveform :: original.webp]
![Restored waveform :: restored.webp]
:::
```

The divider starts halfway across two aligned images. Override with
`::behavior position=35%`. Support arrow keys, named endpoints and a
non-drag alternative. Show both labelled images together for print.
Reject an incompatible crop or aspect ratio.

### 11. Asymmetric feature grid

```md
::: grid bento columns=3
## In the field

::cell span=2
### Capture
![A handheld recorder :: capture.webp]

::cell
### Monitor
Check the signal.

::row
### Review
[Open the guide :: #review]

::cell span=2
### Share
Export a mix.
:::
```

The variant supplies spacing and tile surfaces. Override with
`::appearance radius=large`. Include a nested selector in the wider tile
of the full example. Test an early row, an automatic wrap and multiple
instances reducing to one column.

### 12. Turntable

```md
::: gallery turntable
## See every side
![Front :: front.webp]
![Right :: right.webp]
![Back :: back.webp]
![Left :: left.webp]
:::
```

Step through an ordered set of local frames with previous, next, keys or
drag. Override with `::behavior wrap=none` to stop at the endpoints. Keep
named views for reading and print. A frame sequence cannot substitute for
arbitrary 3D scenes or a physics engine. A future model viewer would need
a separate asset, performance and fallback contract.

## Optional compact YAML

Use ordinary mappings and flow sequences if repeated data, translations
or generated content justify another input. One possible representation
of the benchmark is below. This is a design sample, not accepted CLI input.

```yaml
preset: benchmark
title: "Rendering speed"
unit: "fps"
columns: ["Size","Scene","Studio","Air","Mini"]
rows:
  - ["13″","City",108,72,54]
  - ["13″","Forest",83,62,44]
  - ["15″","City",120,90,68]
  - ["15″","Forest",102,79,58]
```

This example takes nine lines versus ten for Markdown. Prefer Markdown for
prose and nested material. Before adding YAML, compare readability and
editing effort on a story, a multi-view selector and a comparison with
notes. Require equivalent validation, source locations, inheritance and
output through the same model. No custom tags, embedded expressions or
parallel collection of renderers. Consider allowing a table to come from
an existing local data file before duplicating the whole section syntax.

## Implementation and documentation criteria

Start with a shared parser and model for a generic section, hero and grid.
Then implement the benchmark and multi-view selector to test linked choices
and state isolation before moving to other comparisons, media and stories.
Retain existing YAML composition fixtures throughout.

For **each** advanced preset, require all of the following before calling
it complete.

1. Register a reusable preset and list its supported variants. Explain
   inheritance separately from the CLI's existing snapshot scaffolds.
   Verify that an inherited default changes on rebuild, a local override
   survives, and removing that override restores the new default.
2. Document the preset in the [Sections guide](../../docs/zellij-docs/content/03-sections/).
   Include a rendered example, a complete minimal source, a one-setting
   override and the underlying composition. Provide copyable colon,
   at-sign and MDX versions, bundled media, valid links, required fields,
   defaults, limits, keyboard behavior, mobile layout and output fallbacks.
   Link each entry from the section index and the composition guide.
3. Build those exact guide examples as fixtures. Compare normalized content,
   headings, fragments, indexed text, links and assets across all forms.
   Pin diagnostics for invalid input to the originating file and line.
   Test escaped syntax, code samples and older content unchanged.
4. Exercise multiple instances, keyboard and touch, light and dark themes,
   reduced motion, forced colors, narrow screens and print. Verify the
   hosted site and the rich double-click export in both browser engines
   without unplanned requests. Verify a full reading order without
   enhancement. Test the portable and book paths separately and document
   the actual fallback for each. Do not silently omit alternate content.
5. Publish reference material only with the matching implementation and
   version. Preserve any unsupported cases as explicit limitations.

## Single-document compilation

The owner also wants Rust `zel` to compile **one document** after the shared
section implementation. A document should work outside a project without a
`zel.yaml`, sidebar, menu or generated website directory. The development
CLI now implements both the short and explicit HTML forms. See the
[reference](../../docs/zellij-docs/content/02-cli/compile.mdx).
When run in the directory containing
`chapter.md`, the following two commands must produce the same
`chapter.html` with identical rendering and asset handling.

```sh
zel html chapter.md
zel compile chapter.md -o chapter.html
```

Both forms route through the same single-document compiler. Test their
equivalence with the same source and separate clean runs. With a nested
input path, default the short form to a sibling output and resolve explicit
`-o` paths from the working directory.

Other supported forms

```sh
zel pdf chapter.mdx
zel compile summary.yaml -o summary.html
zel compile chapter.md -o out/chapter.pdf
```

The development YAML subset accepts a strict `markdown-prose` mapping
with an optional heading and required inline body. File PDFs support
PNG/JPEG and use ordered stills and tables. Source and media limits,
link policy and diagnostics are covered in the reference. Web assets
stay local to the source folder. Remaining work includes mapping generated
line positions back to the original document for every diagnostic,
broader YAML support, whole-project portable/book paths, and package
qualification on all supported platforms.

### Acceptance criteria

- Accept a Markdown file, an MDX file or a supported Zellij YAML document
  (`.yaml` or `.yml`). Define the supported YAML document shape explicitly.
  Start with one existing validated section or composition. Do not treat
  arbitrary configuration mappings as content or require compact YAML.
- Select HTML by default for `compile`. Infer the requested output from an
  explicit extension. Default to the source basename beside the input.
  Reject conflicting options, overwriting the source, and paths that resolve
  to it. Write only the requested artifact, preserving earlier output on
  failure. Document how to replace an existing output intentionally.
- Keep the existing `zel pdf` shortcut for book projects. With no argument
  or a directory, preserve project discovery, `--out` directory semantics,
  checks and cached or container backend selection. Distinguish a missing
  source file from a missing site. A directory named `notes.md` remains
  a directory. Leave site builds and imports unaffected.
- Use the same validated model, presets, theme defaults, links, heading IDs,
  math and code rules as the site. Resolve referenced local assets relative
  to the source. Never assume neighboring Markdown files are part of a site.
  Report missing assets and references with the original file and position.
  Do not run arbitrary JavaScript, shell commands or MDX imports.
- Target a **self-contained HTML file** viewable via double-click. Include
  the styles, controls, local media and required runtime. Warn or fail clearly
  for an unsupported external dependency. Keep outbound links as links.
  Test after moving only the output to an empty directory with no network.
- Target a complete PDF with selectable text, working links, math, correct
  reading order, and all values or frames for interactive content. Share
  the cached PDF toolchain and its offline policy. Report unsupported
  content rather than silently dropping it.
- Reuse the verified caches under `$ZELLIJ_HOME`. Test cold and warm caches,
  offline mode, paths with spaces and Unicode, invalid input, protected
  outputs, deterministic results and existing commands on supported systems.
  Add one-file examples to Quickstart and the CLI reference when implemented.
