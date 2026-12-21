# Zellij content model — reference for an AI agent

Zellij turns a folder of structured content into a complete website: marketing
pages built from typed sections, and documentation built from MDX. You write
YAML and MDX; there is no code to write and no template to fill in.

Your job, given a codebase or an existing set of documentation, is to produce a
**content folder** that Zellij can build. Nothing else — no React, no Next.js
app, no configuration beyond the files described here.

## Rules that matter more than the details

1. **Never invent a field or a section type.** Anything absent from this
   document may be rejected or discarded; strict checks detect ignored fields. The valid section types are listed below and
   that list is complete.
2. **A section file holds its own text.** Pages reference sections by name and
   may override presentation, never content.
3. **Every internal link must resolve.** Links are validated at build time and a
   broken one fails the build.
4. **Validate before you finish** by running `zellij check <folder>`. It names
   the file behind any problem. Treat a clean run as the definition of done.

## The folder

    content/
    ├── site.yaml          identity, theme, nav and footer          (optional)
    ├── menu.yaml          the top navigation                       (optional)
    ├── pages.yaml         marketing pages, each a list of sections (optional)
    ├── sections/          one file per section, referenced by path
    ├── examples/          sections shown in docs as source + preview (optional)
    ├── assets/            images and video, referenced as assets/…
    └── <guide folders>/   any folder holding a _sidebar.yaml

Every file is optional. A folder containing nothing but one guide folder builds
a complete site.

### Naming and routes

- A guide folder mounts at its own name. A leading number is an ordering hint
  and is stripped: `01-guide/` serves at `/guide`.
- `index.mdx` is the folder's own page; `quickstart.mdx` becomes
  `/guide/quickstart`.
- A section is referenced by its path below `sections/` without the
  extension: `sections/home/hero.yaml` is `home/hero`.

## `site.yaml`

| field | type | |
| --- | --- | --- |
| `language` | string | default `"en"` |
| `direction` | `ltr` \| `rtl` | default `"ltr"` |
| `name` | string | **required** |
| `tagline` | string |  |
| `brand` | object { company, logo, title } | default `{}` |
| `theme` | `midnight` \| `paper` \| `terracotta` \| `mono` \| `aurora` \| `slate` \| `forest` \| `sunburst` \| `carbon` \| `porcelain` \| `cupertino` \| `studio` \| `iris` \| `meridian` \| `kie` \| `lagoon` \| `folio` \| `blueprint` \| `orchid` | default `"paper"` |
| `sidebarStyle` | `plain` \| `panel` \| `tinted` \| `contrast` \| object { light, dark } | default `"plain"` |
| `mode` | `light` \| `dark` \| `system` | default `"system"` |
| `motion` | `none` \| `subtle` \| `expressive` | default `"subtle"` |
| `overrides` | object { accent, accentForeground, radius, fontHeading, fontBody } | default `{}` |
| `home` | string |  |
| `menuOverflowAfter` | integer | default `7` |
| `basePath` | string | default `""` |
| `siteUrl` | string |  |
| `ogImage` | string |  |
| `nav` | object { sticky, align, hideOnScrollDown, transparentOverHero, scrollThreshold, themeToggle, themeSwitcher, search, cta, social, announcement } | default `{}` |
| `footer` | object { columns, legal, social } | default `{}` |
| `analytics` | object { provider, domain } | default `{}` |

**`brand`**

| field | type | |
| --- | --- | --- |
| `company` | object { src, dark, alt, href, newTab } |  |
| `logo` | object { src, dark, alt, href, height } |  |
| `title` | string |  |

**`brand.company`**

| field | type | |
| --- | --- | --- |
| `src` | string | **required** |
| `dark` | string |  |
| `alt` | string | **required** |
| `href` | string | **required** |
| `newTab` | boolean | default `false` |

**`brand.logo`**

| field | type | |
| --- | --- | --- |
| `src` | string | **required** |
| `dark` | string |  |
| `alt` | string |  |
| `href` | string |  |
| `height` | string |  |

**`sidebarStyle`**

| field | type | |
| --- | --- | --- |
| `light` | string | **required** |
| `dark` | string | **required** |

**`overrides`**

| field | type | |
| --- | --- | --- |
| `accent` | string |  |
| `accentForeground` | string |  |
| `radius` | `none` \| `sm` \| `md` \| `lg` \| `xl` |  |
| `fontHeading` | string |  |
| `fontBody` | string |  |

**`nav`**

| field | type | |
| --- | --- | --- |
| `sticky` | boolean | default `true` |
| `align` | `left` \| `center` | default `"center"` |
| `hideOnScrollDown` | boolean | default `false` |
| `transparentOverHero` | boolean | default `true` |
| `scrollThreshold` | integer | default `80` |
| `themeToggle` | boolean | default `false` |
| `themeSwitcher` | boolean | default `false` |
| `search` | boolean | default `false` |
| `cta` | list of object { label, href, style } | default `[]` |
| `social` | object { github, x, linkedin, youtube, discord } |  |
| `announcement` | object { text, link, dismissible } |  |

**`nav.cta`**

| field | type | |
| --- | --- | --- |
| `label` | string | **required** |
| `href` | string | **required** |
| `style` | `primary` \| `secondary` \| `ghost` | default `"primary"` |

**`nav.social`**

| field | type | |
| --- | --- | --- |
| `github` | string |  |
| `x` | string |  |
| `linkedin` | string |  |
| `youtube` | string |  |
| `discord` | string |  |

**`nav.announcement`**

| field | type | |
| --- | --- | --- |
| `text` | string | **required** |
| `link` | object { label, href } |  |
| `dismissible` | boolean | default `true` |

**`footer`**

| field | type | |
| --- | --- | --- |
| `columns` | list of object { heading, links } | default `[]` |
| `legal` | string |  |
| `social` | object { github, x, linkedin, youtube, discord } |  |

**`footer.columns`**

| field | type | |
| --- | --- | --- |
| `heading` | string | **required** |
| `links` | list of object { label, href, page } (min 1) | **required** |

**`footer.social`**

| field | type | |
| --- | --- | --- |
| `github` | string |  |
| `x` | string |  |
| `linkedin` | string |  |
| `youtube` | string |  |
| `discord` | string |  |

**`analytics (option 1)`**

| field | type | |
| --- | --- | --- |
| `provider` | `"none"` | default `"none"` |
| `domain` | string |  |

**`analytics (option 2)`**

| field | type | |
| --- | --- | --- |
| `provider` | `"plausible"` | **required** |
| `domain` | string | **required** |


## `menu.yaml`

A list of items. Each names exactly one target — `page`, `url` or `href` —
or carries `items` to become a dropdown. A child with its own `items` makes
the parent a full-width panel.

| field | type | |
| --- | --- | --- |
| `name` | string | **required** |
| `page` | string |  |
| `url` | string |  |
| `description` | string |  |
| `icon` | string |  |
| `newTab` | boolean |  |
| `wide` | boolean |  |
| `items` | list of object { name, items } \| object { name, page, url, description, icon, newTab } (min 1) |  |

**`items (option 1)`**

| field | type | |
| --- | --- | --- |
| `name` | string | **required** |
| `items` | list of object { name, page, url, description, icon, newTab } (min 1) | **required** |

**`items (option 1).items`**

| field | type | |
| --- | --- | --- |
| `name` | string | **required** |
| `page` | string |  |
| `url` | string |  |
| `description` | string |  |
| `icon` | string |  |
| `newTab` | boolean |  |

**`items (option 2)`**

| field | type | |
| --- | --- | --- |
| `name` | string | **required** |
| `page` | string |  |
| `url` | string |  |
| `description` | string |  |
| `icon` | string |  |
| `newTab` | boolean |  |


## `pages.yaml`

A list of pages. `sections` names files below `sections/`, in the order they
should appear. An entry may be a plain name, or a mapping of `section:` plus
presentation overrides.

| field | type | |
| --- | --- | --- |
| `name` | string | **required** |
| `title` | string |  |
| `description` | string |  |
| `route` | string |  |
| `layout` | `stack` \| `stack-narrow` \| `stack-sidebar` \| `landing` | default `"stack"` |
| `theme` | `midnight` \| `paper` \| `terracotta` \| `mono` \| `aurora` \| `slate` \| `forest` \| `sunburst` \| `carbon` \| `porcelain` \| `cupertino` \| `studio` \| `iris` \| `meridian` \| `kie` \| `lagoon` \| `folio` \| `blueprint` \| `orchid` |  |
| `motion` | `none` \| `subtle` \| `expressive` |  |
| `navHighlight` | string |  |
| `sections` | list of string \| object { id, background, motion, padding, titleGradient, section } | default `[]` |

**`sections`**

| field | type | |
| --- | --- | --- |
| `id` | string |  |
| `background` | `default` \| `tinted` \| `inverted` \| `accent` \| object { gradient } |  |
| `motion` | `none` \| `subtle` \| `expressive` |  |
| `padding` | `none` \| `tight` \| `normal` \| `loose` |  |
| `titleGradient` | list of string (min 2, max 3) |  |
| `section` | string | **required** |

**`sections.background`**

| field | type | |
| --- | --- | --- |
| `gradient` | list of string (min 2, max 3) | **required** |


## `_sidebar.yaml`

Either a bare list of entries, or a mapping with the fields below. An entry
is a page name, or `{ label, items }` to group — groups nest to any depth.

| field | type | |
| --- | --- | --- |
| `title` | string |  |
| `order` | number |  |
| `route` | string |  |
| `description` | string |  |
| `nav` | any | default `[]` |


## Guide pages

A guide folder is any folder containing `_sidebar.yaml`. Pages are `.mdx`
files with frontmatter:

```mdx
---
title: Quickstart
description: Get running in ten minutes.
---

## A heading

Prose, with the components below available without importing them.
```

### Inherited Markdown sections

In a guide or Markdown prose file, open a block with one of the lines below.
Add layout, appearance and behavior overrides before the body. Close with
`:::`. Alternative forms include `@grid promos` through `@end`, or
`<Grid variant="promos">` through `</Grid>` in MDX. Use one syntax per tree.
A link may use `[Label :: #heading]`. An image may use `![Description :: assets/photo.jpg]`.
Use `::actions [Read :: #topic]` for a button.

```md
::: grid promos
::layout columns=2
## Places
### Forest
Listen for birds.
### Shore
Listen for waves.
:::
```

Use headings one level below the title to start items. In a product rail
put `::group name=Travel` after each item heading for category filters.
For feature cards include `::more` before the extra detail in each card.
A paired accordion needs a picture and text for every option. Keep local
media under assets/. See /sections/products, /sections/interactive and
/sections/authoring in the documentation for complete examples.

| Opening line | Inherited pattern |
| --- | --- |
| `::: section` | A blank section with optional layout, appearance and behavior. |
| `::: hero` | A centered headline, copy and actions. |
| `::: hero glow` | A gradient title and a soft halo tied to the theme. |
| `::: hero billboard` | A wide campaign image with a large headline and actions. |
| `::: hero split` | An introduction beside an illustration. |
| `::: section ribbon` | A short announcement with an inline link. |
| `::: section notes` | Compact supporting notes and references. |
| `::: section faq` | Independent expandable answers. |
| `::: grid` | Responsive columns with optional spans and row starts. |
| `::: grid bento` | Asymmetric feature cards. |
| `::: grid promos` | Paired promotions with pictures and actions. |
| `::: grid metrics` | Large numbers with supporting captions. |
| `::: grid directory` | Grouped navigation links. |
| `::: grid specs` | Label and description rows for technical details. |
| `::: selector` | Choose a panel of content. |
| `::: selector finishes` | Swatches controlling several product views. |
| `::: selector stops` | Labelled stops controlling a picture and caption. |
| `::: selector pairs` | One expanded description and matching illustration. |
| `::: compare upgrade` | A picker with an upgrade summary for each option. |
| `::: compare models` | Configurable product columns across grouped tables. |
| `::: compare wipe` | A movable divider between before and after pictures. |
| `::: gallery highlights` | A page at a time with optional films and captions. |
| `::: gallery turntable` | Drag, swipe or step through ordered views. |
| `::: gallery shortcuts` | A scrollable strip of illustrated links. |
| `::: gallery lineup` | A product rail with optional category filters. |
| `::: gallery features` | A rail of cards that open more detail. |
| `::: gallery editorial` | Pan through wide photographs with captions below each frame. |
| `::: gallery cinema` | Wide, snap-aligned panels with captions and links. |
| `::: image hotspots` | Labelled points over a picture. |
| `::: story reveal` | Scroll a translucent reading panel over an opening photograph. |
| `::: story portal` | Expand a photograph or scrub a captioned film beneath a headline. |
| `::: story sequence` | Crossfade aligned illustrations while their captions scroll. |
| `::: story exploded` | Separate transparent product layers as the reader scrolls. |
| `::: story layers` | Pinned pictures that crossfade with the story. |
| `::: story film` | Captioned film chapters linked to scroll progress. |
| `::: benchmark unit=fps` | A chart backed by a table and two selections. |

Use `zel html chapter.md` or `zel compile chapter.md -o chapter.html` for
one self-contained HTML file. Use `zel pdf chapter.md` for its reading
edition with PNG or JPEG images. Use no imports or JavaScript expressions.

### Components available in MDX

`<Callout type="info|tip|warning|danger" title="…">`, `<Steps>` / `<Step>`,
`<Tabs>` / `<Tab label="…">`, `<CodeGroup>`, `<Card>` / `<CardGrid>`,
`<Screenshot src="assets/…" alt="…">`, `<SectionPreview example="…">`,
`<Theorem kind="…" number="…" title="…">` and `<Proof>`.

Fenced code blocks take `title="file.ts"` and `{2,5-6}` line highlighting.
LaTeX goes between `$…$` inline or `$$…$$` display. A `mermaid` fence is
drawn as a diagram.

### Writing style for generated documentation

Write what the code does and why, not what its identifiers are called. A page
that restates the function signature adds nothing a reader could not get from
the file. Prefer a short page that answers one question to a long page that
lists everything.


## Section types

There are 25. Every section also accepts the shared fields `id` (URL anchor), `background`, `padding`, `motion` and `titleGradient`.

### `bento-grid`

| field | type | |
| --- | --- | --- |
| `heading` | string |  |
| `subhead` | string |  |
| `items` | list of object { title, body, icon, image, href, span, background } (min 2) | **required** |

**`items`**

| field | type | |
| --- | --- | --- |
| `title` | string | **required** |
| `body` | string |  |
| `icon` | string |  |
| `image` | string |  |
| `href` | string |  |
| `span` | `normal` \| `wide` \| `tall` \| `large` | default `"normal"` |
| `background` | `default` \| `tinted` \| `inverted` \| `accent` |  |


### `card-carousel`

| field | type | |
| --- | --- | --- |
| `heading` | string |  |
| `subhead` | string |  |
| `link` | object { label, href } |  |
| `cardWidth` | `narrow` \| `medium` \| `wide` | default `"medium"` |
| `items` | list of object { eyebrow, title, body, image, href, background } (min 2) | **required** |

**`link`**

| field | type | |
| --- | --- | --- |
| `label` | string | **required** |
| `href` | string | **required** |

**`items`**

| field | type | |
| --- | --- | --- |
| `eyebrow` | string |  |
| `title` | string | **required** |
| `body` | string |  |
| `image` | string |  |
| `href` | string |  |
| `background` | `default` \| `tinted` \| `inverted` \| `accent` |  |


### `code-cards`

| field | type | |
| --- | --- | --- |
| `heading` | string |  |
| `subhead` | string |  |
| `eyebrow` | string |  |
| `cards` | list of object { eyebrow, title, body, featured, code, href } (min 2, max 4) | **required** |
| `footnote` | string |  |

**`cards`**

| field | type | |
| --- | --- | --- |
| `eyebrow` | string |  |
| `title` | string | **required** |
| `body` | string |  |
| `featured` | boolean | default `false` |
| `code` | object { title, body } | **required** |
| `href` | string |  |

**`cards.code`**

| field | type | |
| --- | --- | --- |
| `title` | string |  |
| `body` | string | **required** |


### `compose`

| field | type | |
| --- | --- | --- |
| `version` | `1` | **required** |
| `label` | string | **required** |
| `layout` | object { kind, gap, align } \| object { kind, columns, gap, align } \| object { kind, backdrop, tone, scrim, height, gap, align } \| object { kind, ratio, gap, align } |  |
| `scroll` | object { pin, distance, start, end, from, to } |  |
| `children` | list of object { type, place, effect, text, level, scale, weight, gradient } \| object { type, place, effect, text, size, tone } \| object { type, place, effect, image, alt, ratio, caption } \| object { type, place, effect, label, href, style } \| object { type, place, effect, value, label } \| object { type, place } \| object { type, label, mediaSide, ratio, fit, itemHeadingLevel, items, place, effect } \| object { type, label, initial, itemHeadingLevel, mediaSide, ratio, fit, presentation, items, place, effect } \| object { type, label, sceneHeadingLevel, distance, mediaSide, scenes } \| object { type, label, headingLevel, content } \| object { type, place, effect, src, poster, tracks, transcript, label, caption } \| object { type, place, effect, body } \| object { type, place, effect, ordered, items } \| object { type, place, effect, text, author } \| object { type, place, effect, name, label, size } \| object { type, place, effect, title, code, language } \| object { type, place, effect, caption, rowLabel, columns, rows } \| object { type, place, effect, summary, body, open } \| object { type, place, effect, label, items } \| object { type, place, effect, label, columns, items } \| object { type, place, effect, layout, scroll, surface, padding, radius, children } (min 1, max 24) | **required** |

**`layout (option 1)`**

| field | type | |
| --- | --- | --- |
| `kind` | `"stack"` | **required** |
| `gap` | `none` \| `small` \| `medium` \| `large` |  |
| `align` | `start` \| `center` \| `end` \| `stretch` |  |

**`layout (option 2)`**

| field | type | |
| --- | --- | --- |
| `kind` | `"grid"` | **required** |
| `columns` | integer | default `3` |
| `gap` | `none` \| `small` \| `medium` \| `large` |  |
| `align` | `start` \| `center` \| `end` \| `stretch` |  |

**`layout (option 3)`**

| field | type | |
| --- | --- | --- |
| `kind` | `"layers"` | **required** |
| `backdrop` | object { kind, src, alt } \| object { kind, src, poster, label } | **required** |
| `tone` | `dark` \| `light` | default `"dark"` |
| `scrim` | number | default `0.65` |
| `height` | `compact` \| `medium` \| `tall` | default `"medium"` |
| `gap` | `none` \| `small` \| `medium` \| `large` |  |
| `align` | `start` \| `center` \| `end` \| `stretch` |  |

**`layout (option 3).backdrop (option 1)`**

| field | type | |
| --- | --- | --- |
| `kind` | `"image"` | **required** |
| `src` | string | **required** |
| `alt` | string | default `""` |

**`layout (option 3).backdrop (option 2)`**

| field | type | |
| --- | --- | --- |
| `kind` | `"video"` | **required** |
| `src` | string | **required** |
| `poster` | string | **required** |
| `label` | string | **required** |

**`layout (option 4)`**

| field | type | |
| --- | --- | --- |
| `kind` | `"split"` | **required** |
| `ratio` | `equal` \| `wide-start` \| `wide-end` | default `"equal"` |
| `gap` | `none` \| `small` \| `medium` \| `large` |  |
| `align` | `start` \| `center` \| `end` \| `stretch` |  |

**`scroll`**

| field | type | |
| --- | --- | --- |
| `pin` | boolean | default `true` |
| `distance` | number | default `1` |
| `start` | number | default `0` |
| `end` | number | default `1` |
| `from` | object { y, scale, opacity } | **required** |
| `to` | object { y, scale, opacity } | **required** |

**`scroll.from`**

| field | type | |
| --- | --- | --- |
| `y` | number | default `0` |
| `scale` | number | default `1` |
| `opacity` | number | default `1` |

**`scroll.to`**

| field | type | |
| --- | --- | --- |
| `y` | number | default `0` |
| `scale` | number | default `1` |
| `opacity` | number | default `1` |

**`children (option 1)`**

| field | type | |
| --- | --- | --- |
| `type` | `"heading"` | **required** |
| `place` | `top-start` \| `top-center` \| `top-end` \| `center-start` \| `center` \| `center-end` \| `bottom-start` \| `bottom-center` \| `bottom-end` |  |
| `effect` | `none` \| `reveal` |  |
| `text` | string | **required** |
| `level` | integer | default `2` |
| `scale` | `display` \| `title` \| `subtitle` | default `"title"` |
| `weight` | `regular` \| `semibold` \| `bold` | default `"bold"` |
| `gradient` | object { colors, effect } |  |

**`children (option 1).gradient`**

| field | type | |
| --- | --- | --- |
| `colors` | list of `fg` \| `muted` \| `accent` \| `accent-fg` \| `inverted-fg` \| string (min 2, max 3) | **required** |
| `effect` | `none` \| `reveal` | default `"none"` |

**`children (option 2)`**

| field | type | |
| --- | --- | --- |
| `type` | `"text"` | **required** |
| `place` | `top-start` \| `top-center` \| `top-end` \| `center-start` \| `center` \| `center-end` \| `bottom-start` \| `bottom-center` \| `bottom-end` |  |
| `effect` | `none` \| `reveal` |  |
| `text` | string | **required** |
| `size` | `small` \| `body` \| `lead` | default `"body"` |
| `tone` | `normal` \| `muted` | default `"normal"` |

**`children (option 3)`**

| field | type | |
| --- | --- | --- |
| `type` | `"image"` | **required** |
| `place` | `top-start` \| `top-center` \| `top-end` \| `center-start` \| `center` \| `center-end` \| `bottom-start` \| `bottom-center` \| `bottom-end` |  |
| `effect` | `none` \| `reveal` |  |
| `image` | string | **required** |
| `alt` | string | **required** |
| `ratio` | `landscape` \| `square` \| `portrait` | default `"landscape"` |
| `caption` | string |  |

**`children (option 4)`**

| field | type | |
| --- | --- | --- |
| `type` | `"button"` | **required** |
| `place` | `top-start` \| `top-center` \| `top-end` \| `center-start` \| `center` \| `center-end` \| `bottom-start` \| `bottom-center` \| `bottom-end` |  |
| `effect` | `none` \| `reveal` |  |
| `label` | string | **required** |
| `href` | string | **required** |
| `style` | `primary` \| `secondary` \| `ghost` | default `"primary"` |

**`children (option 5)`**

| field | type | |
| --- | --- | --- |
| `type` | `"stat"` | **required** |
| `place` | `top-start` \| `top-center` \| `top-end` \| `center-start` \| `center` \| `center-end` \| `bottom-start` \| `bottom-center` \| `bottom-end` |  |
| `effect` | `none` \| `reveal` |  |
| `value` | string | **required** |
| `label` | string | **required** |

**`children (option 6)`**

| field | type | |
| --- | --- | --- |
| `type` | `"divider"` | **required** |
| `place` | `top-start` \| `top-center` \| `top-end` \| `center-start` \| `center` \| `center-end` \| `bottom-start` \| `bottom-center` \| `bottom-end` |  |

**`children (option 7)`**

| field | type | |
| --- | --- | --- |
| `type` | `"media-accordion"` | **required** |
| `label` | string | **required** |
| `mediaSide` | `start` \| `end` | default `"end"` |
| `ratio` | `landscape` \| `square` \| `portrait` | default `"landscape"` |
| `fit` | `contain` \| `cover` | default `"contain"` |
| `itemHeadingLevel` | integer | default `3` |
| `items` | list of object { title, body, image, alt, caption } (min 2, max 8) | **required** |
| `place` | `top-start` \| `top-center` \| `top-end` \| `center-start` \| `center` \| `center-end` \| `bottom-start` \| `bottom-center` \| `bottom-end` |  |
| `effect` | `none` \| `reveal` |  |

**`children (option 7).items`**

| field | type | |
| --- | --- | --- |
| `title` | string | **required** |
| `body` | string | **required** |
| `image` | string | **required** |
| `alt` | string | **required** |
| `caption` | string |  |

**`children (option 8)`**

| field | type | |
| --- | --- | --- |
| `type` | `"selector"` | **required** |
| `label` | string | **required** |
| `initial` | string |  |
| `itemHeadingLevel` | integer | default `3` |
| `mediaSide` | `start` \| `end` | default `"end"` |
| `ratio` | `landscape` \| `square` \| `portrait` | default `"landscape"` |
| `fit` | `contain` \| `cover` | default `"contain"` |
| `presentation` | `segmented` \| `swatches` | default `"segmented"` |
| `items` | list of object { id, label, heading, body, media, facts, cta, swatch } (min 2, max 8) | **required** |
| `place` | `top-start` \| `top-center` \| `top-end` \| `center-start` \| `center` \| `center-end` \| `bottom-start` \| `bottom-center` \| `bottom-end` |  |
| `effect` | `none` \| `reveal` |  |

**`children (option 8).items`**

| field | type | |
| --- | --- | --- |
| `id` | string | **required** |
| `label` | string | **required** |
| `heading` | string | **required** |
| `body` | string | **required** |
| `media` | object { image, alt, caption } |  |
| `facts` | list of object { label, value } (min 1, max 8) |  |
| `cta` | object { label, href, style } |  |
| `swatch` | string |  |

**`children (option 9)`**

| field | type | |
| --- | --- | --- |
| `type` | `"explorer"` | **required** |
| `label` | string | **required** |
| `initial` | string |  |
| `itemHeadingLevel` | integer | default `3` |
| `mediaSide` | `start` \| `end` | default `"end"` |
| `ratio` | `landscape` \| `square` \| `portrait` | default `"landscape"` |
| `fit` | `contain` \| `cover` | default `"contain"` |
| `presentation` | `tabs` \| `list` | default `"tabs"` |
| `items` | list of object { id, label, heading, body, media, facts, cta } (min 2, max 8) | **required** |
| `place` | `top-start` \| `top-center` \| `top-end` \| `center-start` \| `center` \| `center-end` \| `bottom-start` \| `bottom-center` \| `bottom-end` |  |
| `effect` | `none` \| `reveal` |  |

**`children (option 9).items`**

| field | type | |
| --- | --- | --- |
| `id` | string | **required** |
| `label` | string | **required** |
| `heading` | string | **required** |
| `body` | string | **required** |
| `media` | object { image, alt, caption } |  |
| `facts` | list of object { label, value } (min 1, max 8) |  |
| `cta` | object { label, href, style } |  |

**`children (option 10)`**

| field | type | |
| --- | --- | --- |
| `type` | `"story"` | **required** |
| `label` | string | **required** |
| `sceneHeadingLevel` | integer | default `3` |
| `distance` | number | default `1` |
| `mediaSide` | `start` \| `end` | default `"end"` |
| `scenes` | list of object { heading, body, media, cta } (min 2, max 8) | **required** |

**`children (option 10).scenes`**

| field | type | |
| --- | --- | --- |
| `heading` | string | **required** |
| `body` | string | **required** |
| `media` | object { kind, src, alt } \| object { kind, src, poster, tracks, transcript, label, start, end } | **required** |
| `cta` | object { label, href, style } |  |

**`children (option 11)`**

| field | type | |
| --- | --- | --- |
| `type` | `"section"` | **required** |
| `label` | string | **required** |
| `headingLevel` | integer | default `2` |
| `content` | object { type, titleGradient, heading, logos } \| object { type, titleGradient, eyebrow, heading, subhead, columns, items } \| object { type, titleGradient, heading, stats } \| object { type, titleGradient, heading, subhead, tiers } \| object { type, titleGradient, headline, body, command, cta } \| object { type, titleGradient, heading, subhead, items } \| object { type, titleGradient, heading, subhead, columns, people } | **required** |

**`children (option 11).content (option 1)`**

| field | type | |
| --- | --- | --- |
| `type` | `"logo-strip"` | **required** |
| `titleGradient` | list of string (min 2, max 3) |  |
| `heading` | string |  |
| `logos` | list of string (min 1, max 16) | **required** |

**`children (option 11).content (option 2)`**

| field | type | |
| --- | --- | --- |
| `type` | `"feature-grid"` | **required** |
| `titleGradient` | list of string (min 2, max 3) |  |
| `eyebrow` | string |  |
| `heading` | string |  |
| `subhead` | string |  |
| `columns` | `2` \| `3` \| `4` | default `3` |
| `items` | list of object { icon, title, body, href } (min 1, max 12) | **required** |

**`children (option 11).content (option 3)`**

| field | type | |
| --- | --- | --- |
| `type` | `"stats-band"` | **required** |
| `titleGradient` | list of string (min 2, max 3) |  |
| `heading` | string |  |
| `stats` | list of object { value, label, prefix, suffix } (min 3, max 5) | **required** |

**`children (option 11).content (option 4)`**

| field | type | |
| --- | --- | --- |
| `type` | `"pricing-table"` | **required** |
| `titleGradient` | list of string (min 2, max 3) |  |
| `heading` | string |  |
| `subhead` | string |  |
| `tiers` | list of object { name, price, period, description, features, cta, highlighted } (min 1, max 4) | **required** |

**`children (option 11).content (option 5)`**

| field | type | |
| --- | --- | --- |
| `type` | `"cta-banner"` | **required** |
| `titleGradient` | list of string (min 2, max 3) |  |
| `headline` | string | **required** |
| `body` | string |  |
| `command` | string |  |
| `cta` | object { label, href, style } \| list of object { label, href, style } (max 2) |  |

**`children (option 11).content (option 6)`**

| field | type | |
| --- | --- | --- |
| `type` | `"bento-grid"` | **required** |
| `titleGradient` | list of string (min 2, max 3) |  |
| `heading` | string |  |
| `subhead` | string |  |
| `items` | list of object { title, body, icon, image, href, span, background } (min 2, max 12) | **required** |

**`children (option 11).content (option 7)`**

| field | type | |
| --- | --- | --- |
| `type` | `"timeline"` | **required** |
| `titleGradient` | list of string (min 2, max 3) |  |
| `heading` | string |  |
| `subhead` | string |  |
| `items` | list of object { date, title, body, image, icon } (min 2, max 12) | **required** |

**`children (option 11).content (option 8)`**

| field | type | |
| --- | --- | --- |
| `type` | `"team-grid"` | **required** |
| `titleGradient` | list of string (min 2, max 3) |  |
| `heading` | string |  |
| `subhead` | string |  |
| `columns` | `2` \| `3` \| `4` | default `3` |
| `people` | list of object { name, role, bio, photo, links } (min 1, max 12) | **required** |

**`children (option 12)`**

| field | type | |
| --- | --- | --- |
| `type` | `"video"` | **required** |
| `place` | `top-start` \| `top-center` \| `top-end` \| `center-start` \| `center` \| `center-end` \| `bottom-start` \| `bottom-center` \| `bottom-end` |  |
| `effect` | `none` \| `reveal` |  |
| `src` | string | **required** |
| `poster` | string |  |
| `tracks` | list of object { src, kind, srclang, label } (max 8) |  |
| `transcript` | string |  |
| `label` | string | **required** |
| `caption` | string |  |

**`children (option 12).tracks`**

| field | type | |
| --- | --- | --- |
| `src` | string | **required** |
| `kind` | `captions` \| `subtitles` | default `"captions"` |
| `srclang` | string | **required** |
| `label` | string | **required** |

**`children (option 13)`**

| field | type | |
| --- | --- | --- |
| `type` | `"prose"` | **required** |
| `place` | `top-start` \| `top-center` \| `top-end` \| `center-start` \| `center` \| `center-end` \| `bottom-start` \| `bottom-center` \| `bottom-end` |  |
| `effect` | `none` \| `reveal` |  |
| `body` | string | **required** |

**`children (option 14)`**

| field | type | |
| --- | --- | --- |
| `type` | `"list"` | **required** |
| `place` | `top-start` \| `top-center` \| `top-end` \| `center-start` \| `center` \| `center-end` \| `bottom-start` \| `bottom-center` \| `bottom-end` |  |
| `effect` | `none` \| `reveal` |  |
| `ordered` | boolean | default `false` |
| `items` | list of string (min 1, max 24) | **required** |

**`children (option 15)`**

| field | type | |
| --- | --- | --- |
| `type` | `"quote"` | **required** |
| `place` | `top-start` \| `top-center` \| `top-end` \| `center-start` \| `center` \| `center-end` \| `bottom-start` \| `bottom-center` \| `bottom-end` |  |
| `effect` | `none` \| `reveal` |  |
| `text` | string | **required** |
| `author` | string | **required** |

**`children (option 16)`**

| field | type | |
| --- | --- | --- |
| `type` | `"icon"` | **required** |
| `place` | `top-start` \| `top-center` \| `top-end` \| `center-start` \| `center` \| `center-end` \| `bottom-start` \| `bottom-center` \| `bottom-end` |  |
| `effect` | `none` \| `reveal` |  |
| `name` | string | **required** |
| `label` | string | **required** |
| `size` | `small` \| `medium` \| `large` | default `"medium"` |

**`children (option 17)`**

| field | type | |
| --- | --- | --- |
| `type` | `"code"` | **required** |
| `place` | `top-start` \| `top-center` \| `top-end` \| `center-start` \| `center` \| `center-end` \| `bottom-start` \| `bottom-center` \| `bottom-end` |  |
| `effect` | `none` \| `reveal` |  |
| `title` | string | **required** |
| `code` | string | **required** |
| `language` | string |  |

**`children (option 18)`**

| field | type | |
| --- | --- | --- |
| `type` | `"table"` | **required** |
| `place` | `top-start` \| `top-center` \| `top-end` \| `center-start` \| `center` \| `center-end` \| `bottom-start` \| `bottom-center` \| `bottom-end` |  |
| `effect` | `none` \| `reveal` |  |
| `caption` | string | **required** |
| `rowLabel` | string | **required** |
| `columns` | list of string (min 1, max 8) | **required** |
| `rows` | list of object { label, cells } (min 1, max 40) | **required** |

**`children (option 18).rows`**

| field | type | |
| --- | --- | --- |
| `label` | string | **required** |
| `cells` | list of string (min 1, max 8) | **required** |

**`children (option 19)`**

| field | type | |
| --- | --- | --- |
| `type` | `"disclosure"` | **required** |
| `place` | `top-start` \| `top-center` \| `top-end` \| `center-start` \| `center` \| `center-end` \| `bottom-start` \| `bottom-center` \| `bottom-end` |  |
| `effect` | `none` \| `reveal` |  |
| `summary` | string | **required** |
| `body` | string | **required** |
| `open` | boolean | default `false` |

**`children (option 20)`**

| field | type | |
| --- | --- | --- |
| `type` | `"carousel"` | **required** |
| `place` | `top-start` \| `top-center` \| `top-end` \| `center-start` \| `center` \| `center-end` \| `bottom-start` \| `bottom-center` \| `bottom-end` |  |
| `effect` | `none` \| `reveal` |  |
| `label` | string | **required** |
| `items` | list of object { title, body, image, alt, href } (min 2, max 12) | **required** |

**`children (option 20).items`**

| field | type | |
| --- | --- | --- |
| `title` | string | **required** |
| `body` | string |  |
| `image` | string |  |
| `alt` | string | default `""` |
| `href` | string |  |

**`children (option 21)`**

| field | type | |
| --- | --- | --- |
| `type` | `"gallery"` | **required** |
| `place` | `top-start` \| `top-center` \| `top-end` \| `center-start` \| `center` \| `center-end` \| `bottom-start` \| `bottom-center` \| `bottom-end` |  |
| `effect` | `none` \| `reveal` |  |
| `label` | string | **required** |
| `columns` | integer | default `3` |
| `items` | list of object { image, alt, caption } (min 1, max 12) | **required** |

**`children (option 21).items`**

| field | type | |
| --- | --- | --- |
| `image` | string | **required** |
| `alt` | string | **required** |
| `caption` | string |  |

**`children (option 22)`**

| field | type | |
| --- | --- | --- |
| `type` | `"group"` | **required** |
| `place` | `top-start` \| `top-center` \| `top-end` \| `center-start` \| `center` \| `center-end` \| `bottom-start` \| `bottom-center` \| `bottom-end` |  |
| `effect` | `none` \| `reveal` |  |
| `layout` | object { kind, gap, align } \| object { kind, columns, gap, align } \| object { kind, backdrop, tone, scrim, height, gap, align } \| object { kind, ratio, gap, align } |  |
| `scroll` | object { pin, distance, start, end, from, to } |  |
| `surface` | `plain` \| `tinted` \| `inverted` \| `accent` | default `"plain"` |
| `padding` | `none` \| `small` \| `medium` \| `large` | default `"none"` |
| `radius` | `none` \| `medium` \| `large` | default `"none"` |
| `children` | list of object { type, place, effect, text, level, scale, weight, gradient } \| object { type, place, effect, text, size, tone } \| object { type, place, effect, image, alt, ratio, caption } \| object { type, place, effect, label, href, style } \| object { type, place, effect, value, label } \| object { type, place } \| object { type, label, mediaSide, ratio, fit, itemHeadingLevel, items, place, effect } \| object { type, label, initial, itemHeadingLevel, mediaSide, ratio, fit, presentation, items, place, effect } \| object { type, label, sceneHeadingLevel, distance, mediaSide, scenes } \| object { type, label, headingLevel, content } \| object { type, place, effect, src, poster, tracks, transcript, label, caption } \| object { type, place, effect, body } \| object { type, place, effect, ordered, items } \| object { type, place, effect, text, author } \| object { type, place, effect, name, label, size } \| object { type, place, effect, title, code, language } \| object { type, place, effect, caption, rowLabel, columns, rows } \| object { type, place, effect, summary, body, open } \| object { type, place, effect, label, items } \| object { type, place, effect, label, columns, items } \| object { type, place, effect, layout, scroll, surface, padding, radius, children } (min 1, max 24) | **required** |

**`children (option 22).layout (option 1)`**

| field | type | |
| --- | --- | --- |
| `kind` | `"stack"` | **required** |
| `gap` | `none` \| `small` \| `medium` \| `large` |  |
| `align` | `start` \| `center` \| `end` \| `stretch` |  |

**`children (option 22).layout (option 2)`**

| field | type | |
| --- | --- | --- |
| `kind` | `"grid"` | **required** |
| `columns` | integer | default `3` |
| `gap` | `none` \| `small` \| `medium` \| `large` |  |
| `align` | `start` \| `center` \| `end` \| `stretch` |  |

**`children (option 22).layout (option 3)`**

| field | type | |
| --- | --- | --- |
| `kind` | `"layers"` | **required** |
| `backdrop` | object { kind, src, alt } \| object { kind, src, poster, label } | **required** |
| `tone` | `dark` \| `light` | default `"dark"` |
| `scrim` | number | default `0.65` |
| `height` | `compact` \| `medium` \| `tall` | default `"medium"` |
| `gap` | `none` \| `small` \| `medium` \| `large` |  |
| `align` | `start` \| `center` \| `end` \| `stretch` |  |

**`children (option 22).layout (option 4)`**

| field | type | |
| --- | --- | --- |
| `kind` | `"split"` | **required** |
| `ratio` | `equal` \| `wide-start` \| `wide-end` | default `"equal"` |
| `gap` | `none` \| `small` \| `medium` \| `large` |  |
| `align` | `start` \| `center` \| `end` \| `stretch` |  |

**`children (option 22).scroll`**

| field | type | |
| --- | --- | --- |
| `pin` | boolean | default `true` |
| `distance` | number | default `1` |
| `start` | number | default `0` |
| `end` | number | default `1` |
| `from` | object { y, scale, opacity } | **required** |
| `to` | object { y, scale, opacity } | **required** |

**`children (option 22).children (option 1)`**

| field | type | |
| --- | --- | --- |
| `type` | `"heading"` | **required** |
| `place` | `top-start` \| `top-center` \| `top-end` \| `center-start` \| `center` \| `center-end` \| `bottom-start` \| `bottom-center` \| `bottom-end` |  |
| `effect` | `none` \| `reveal` |  |
| `text` | string | **required** |
| `level` | integer | default `2` |
| `scale` | `display` \| `title` \| `subtitle` | default `"title"` |
| `weight` | `regular` \| `semibold` \| `bold` | default `"bold"` |
| `gradient` | object { colors, effect } |  |

**`children (option 22).children (option 2)`**

| field | type | |
| --- | --- | --- |
| `type` | `"text"` | **required** |
| `place` | `top-start` \| `top-center` \| `top-end` \| `center-start` \| `center` \| `center-end` \| `bottom-start` \| `bottom-center` \| `bottom-end` |  |
| `effect` | `none` \| `reveal` |  |
| `text` | string | **required** |
| `size` | `small` \| `body` \| `lead` | default `"body"` |
| `tone` | `normal` \| `muted` | default `"normal"` |

**`children (option 22).children (option 3)`**

| field | type | |
| --- | --- | --- |
| `type` | `"image"` | **required** |
| `place` | `top-start` \| `top-center` \| `top-end` \| `center-start` \| `center` \| `center-end` \| `bottom-start` \| `bottom-center` \| `bottom-end` |  |
| `effect` | `none` \| `reveal` |  |
| `image` | string | **required** |
| `alt` | string | **required** |
| `ratio` | `landscape` \| `square` \| `portrait` | default `"landscape"` |
| `caption` | string |  |

**`children (option 22).children (option 4)`**

| field | type | |
| --- | --- | --- |
| `type` | `"button"` | **required** |
| `place` | `top-start` \| `top-center` \| `top-end` \| `center-start` \| `center` \| `center-end` \| `bottom-start` \| `bottom-center` \| `bottom-end` |  |
| `effect` | `none` \| `reveal` |  |
| `label` | string | **required** |
| `href` | string | **required** |
| `style` | `primary` \| `secondary` \| `ghost` | default `"primary"` |

**`children (option 22).children (option 5)`**

| field | type | |
| --- | --- | --- |
| `type` | `"stat"` | **required** |
| `place` | `top-start` \| `top-center` \| `top-end` \| `center-start` \| `center` \| `center-end` \| `bottom-start` \| `bottom-center` \| `bottom-end` |  |
| `effect` | `none` \| `reveal` |  |
| `value` | string | **required** |
| `label` | string | **required** |

**`children (option 22).children (option 6)`**

| field | type | |
| --- | --- | --- |
| `type` | `"divider"` | **required** |
| `place` | `top-start` \| `top-center` \| `top-end` \| `center-start` \| `center` \| `center-end` \| `bottom-start` \| `bottom-center` \| `bottom-end` |  |

**`children (option 22).children (option 7)`**

| field | type | |
| --- | --- | --- |
| `type` | `"media-accordion"` | **required** |
| `label` | string | **required** |
| `mediaSide` | `start` \| `end` | default `"end"` |
| `ratio` | `landscape` \| `square` \| `portrait` | default `"landscape"` |
| `fit` | `contain` \| `cover` | default `"contain"` |
| `itemHeadingLevel` | integer | default `3` |
| `items` | list of object { title, body, image, alt, caption } (min 2, max 8) | **required** |
| `place` | `top-start` \| `top-center` \| `top-end` \| `center-start` \| `center` \| `center-end` \| `bottom-start` \| `bottom-center` \| `bottom-end` |  |
| `effect` | `none` \| `reveal` |  |

**`children (option 22).children (option 8)`**

| field | type | |
| --- | --- | --- |
| `type` | `"selector"` | **required** |
| `label` | string | **required** |
| `initial` | string |  |
| `itemHeadingLevel` | integer | default `3` |
| `mediaSide` | `start` \| `end` | default `"end"` |
| `ratio` | `landscape` \| `square` \| `portrait` | default `"landscape"` |
| `fit` | `contain` \| `cover` | default `"contain"` |
| `presentation` | `segmented` \| `swatches` | default `"segmented"` |
| `items` | list of object { id, label, heading, body, media, facts, cta, swatch } (min 2, max 8) | **required** |
| `place` | `top-start` \| `top-center` \| `top-end` \| `center-start` \| `center` \| `center-end` \| `bottom-start` \| `bottom-center` \| `bottom-end` |  |
| `effect` | `none` \| `reveal` |  |

**`children (option 22).children (option 9)`**

| field | type | |
| --- | --- | --- |
| `type` | `"explorer"` | **required** |
| `label` | string | **required** |
| `initial` | string |  |
| `itemHeadingLevel` | integer | default `3` |
| `mediaSide` | `start` \| `end` | default `"end"` |
| `ratio` | `landscape` \| `square` \| `portrait` | default `"landscape"` |
| `fit` | `contain` \| `cover` | default `"contain"` |
| `presentation` | `tabs` \| `list` | default `"tabs"` |
| `items` | list of object { id, label, heading, body, media, facts, cta } (min 2, max 8) | **required** |
| `place` | `top-start` \| `top-center` \| `top-end` \| `center-start` \| `center` \| `center-end` \| `bottom-start` \| `bottom-center` \| `bottom-end` |  |
| `effect` | `none` \| `reveal` |  |

**`children (option 22).children (option 10)`**

| field | type | |
| --- | --- | --- |
| `type` | `"story"` | **required** |
| `label` | string | **required** |
| `sceneHeadingLevel` | integer | default `3` |
| `distance` | number | default `1` |
| `mediaSide` | `start` \| `end` | default `"end"` |
| `scenes` | list of object { heading, body, media, cta } (min 2, max 8) | **required** |

**`children (option 22).children (option 11)`**

| field | type | |
| --- | --- | --- |
| `type` | `"section"` | **required** |
| `label` | string | **required** |
| `headingLevel` | integer | default `2` |
| `content` | object { type, titleGradient, heading, logos } \| object { type, titleGradient, eyebrow, heading, subhead, columns, items } \| object { type, titleGradient, heading, stats } \| object { type, titleGradient, heading, subhead, tiers } \| object { type, titleGradient, headline, body, command, cta } \| object { type, titleGradient, heading, subhead, items } \| object { type, titleGradient, heading, subhead, columns, people } | **required** |

**`children (option 22).children (option 12)`**

| field | type | |
| --- | --- | --- |
| `type` | `"video"` | **required** |
| `place` | `top-start` \| `top-center` \| `top-end` \| `center-start` \| `center` \| `center-end` \| `bottom-start` \| `bottom-center` \| `bottom-end` |  |
| `effect` | `none` \| `reveal` |  |
| `src` | string | **required** |
| `poster` | string |  |
| `tracks` | list of object { src, kind, srclang, label } (max 8) |  |
| `transcript` | string |  |
| `label` | string | **required** |
| `caption` | string |  |

**`children (option 22).children (option 13)`**

| field | type | |
| --- | --- | --- |
| `type` | `"prose"` | **required** |
| `place` | `top-start` \| `top-center` \| `top-end` \| `center-start` \| `center` \| `center-end` \| `bottom-start` \| `bottom-center` \| `bottom-end` |  |
| `effect` | `none` \| `reveal` |  |
| `body` | string | **required** |

**`children (option 22).children (option 14)`**

| field | type | |
| --- | --- | --- |
| `type` | `"list"` | **required** |
| `place` | `top-start` \| `top-center` \| `top-end` \| `center-start` \| `center` \| `center-end` \| `bottom-start` \| `bottom-center` \| `bottom-end` |  |
| `effect` | `none` \| `reveal` |  |
| `ordered` | boolean | default `false` |
| `items` | list of string (min 1, max 24) | **required** |

**`children (option 22).children (option 15)`**

| field | type | |
| --- | --- | --- |
| `type` | `"quote"` | **required** |
| `place` | `top-start` \| `top-center` \| `top-end` \| `center-start` \| `center` \| `center-end` \| `bottom-start` \| `bottom-center` \| `bottom-end` |  |
| `effect` | `none` \| `reveal` |  |
| `text` | string | **required** |
| `author` | string | **required** |

**`children (option 22).children (option 16)`**

| field | type | |
| --- | --- | --- |
| `type` | `"icon"` | **required** |
| `place` | `top-start` \| `top-center` \| `top-end` \| `center-start` \| `center` \| `center-end` \| `bottom-start` \| `bottom-center` \| `bottom-end` |  |
| `effect` | `none` \| `reveal` |  |
| `name` | string | **required** |
| `label` | string | **required** |
| `size` | `small` \| `medium` \| `large` | default `"medium"` |

**`children (option 22).children (option 17)`**

| field | type | |
| --- | --- | --- |
| `type` | `"code"` | **required** |
| `place` | `top-start` \| `top-center` \| `top-end` \| `center-start` \| `center` \| `center-end` \| `bottom-start` \| `bottom-center` \| `bottom-end` |  |
| `effect` | `none` \| `reveal` |  |
| `title` | string | **required** |
| `code` | string | **required** |
| `language` | string |  |

**`children (option 22).children (option 18)`**

| field | type | |
| --- | --- | --- |
| `type` | `"table"` | **required** |
| `place` | `top-start` \| `top-center` \| `top-end` \| `center-start` \| `center` \| `center-end` \| `bottom-start` \| `bottom-center` \| `bottom-end` |  |
| `effect` | `none` \| `reveal` |  |
| `caption` | string | **required** |
| `rowLabel` | string | **required** |
| `columns` | list of string (min 1, max 8) | **required** |
| `rows` | list of object { label, cells } (min 1, max 40) | **required** |

**`children (option 22).children (option 19)`**

| field | type | |
| --- | --- | --- |
| `type` | `"disclosure"` | **required** |
| `place` | `top-start` \| `top-center` \| `top-end` \| `center-start` \| `center` \| `center-end` \| `bottom-start` \| `bottom-center` \| `bottom-end` |  |
| `effect` | `none` \| `reveal` |  |
| `summary` | string | **required** |
| `body` | string | **required** |
| `open` | boolean | default `false` |

**`children (option 22).children (option 20)`**

| field | type | |
| --- | --- | --- |
| `type` | `"carousel"` | **required** |
| `place` | `top-start` \| `top-center` \| `top-end` \| `center-start` \| `center` \| `center-end` \| `bottom-start` \| `bottom-center` \| `bottom-end` |  |
| `effect` | `none` \| `reveal` |  |
| `label` | string | **required** |
| `items` | list of object { title, body, image, alt, href } (min 2, max 12) | **required** |

**`children (option 22).children (option 21)`**

| field | type | |
| --- | --- | --- |
| `type` | `"gallery"` | **required** |
| `place` | `top-start` \| `top-center` \| `top-end` \| `center-start` \| `center` \| `center-end` \| `bottom-start` \| `bottom-center` \| `bottom-end` |  |
| `effect` | `none` \| `reveal` |  |
| `label` | string | **required** |
| `columns` | integer | default `3` |
| `items` | list of object { image, alt, caption } (min 1, max 12) | **required** |

**`children (option 22).children (option 22)`**

| field | type | |
| --- | --- | --- |
| `type` | `"group"` | **required** |
| `place` | `top-start` \| `top-center` \| `top-end` \| `center-start` \| `center` \| `center-end` \| `bottom-start` \| `bottom-center` \| `bottom-end` |  |
| `effect` | `none` \| `reveal` |  |
| `layout` | object { kind, gap, align } \| object { kind, columns, gap, align } \| object { kind, backdrop, tone, scrim, height, gap, align } \| object { kind, ratio, gap, align } |  |
| `scroll` | object { pin, distance, start, end, from, to } |  |
| `surface` | `plain` \| `tinted` \| `inverted` \| `accent` | default `"plain"` |
| `padding` | `none` \| `small` \| `medium` \| `large` | default `"none"` |
| `radius` | `none` \| `medium` \| `large` | default `"none"` |
| `children` | list of object { type, place, effect, text, level, scale, weight, gradient } \| object { type, place, effect, text, size, tone } \| object { type, place, effect, image, alt, ratio, caption } \| object { type, place, effect, label, href, style } \| object { type, place, effect, value, label } \| object { type, place } \| object { type, label, mediaSide, ratio, fit, itemHeadingLevel, items, place, effect } \| object { type, label, initial, itemHeadingLevel, mediaSide, ratio, fit, presentation, items, place, effect } \| object { type, label, sceneHeadingLevel, distance, mediaSide, scenes } \| object { type, label, headingLevel, content } \| object { type, place, effect, src, poster, tracks, transcript, label, caption } \| object { type, place, effect, body } \| object { type, place, effect, ordered, items } \| object { type, place, effect, text, author } \| object { type, place, effect, name, label, size } \| object { type, place, effect, title, code, language } \| object { type, place, effect, caption, rowLabel, columns, rows } \| object { type, place, effect, summary, body, open } \| object { type, place, effect, label, items } \| object { type, place, effect, label, columns, items } \| object { type, place, effect, layout, scroll, surface, padding, radius, children } (min 1, max 24) | **required** |

Version 1: `children` accepts heading, text (inline Markdown), image, button, stat, divider, media-accordion, video, prose (plain Markdown), list, quote, icon, code, table, disclosure, carousel, gallery, selector, explorer, story, section and group. Groups use the same child vocabulary; at most three groups may nest along a path. A section has at most 128 elements and one level-1 heading. Layouts are stack, grid (2–4 columns), split or layers with an image/video backdrop; grids/splits collapse below 760px of available container width, and mobile/print retain source order. Video requires a label and src; poster, caption, WebVTT tracks and transcript are optional. Self-hosted videos use native controls without JavaScript; external embeds require a play action and retain a source link. Heading gradients may reveal with viewport visibility; no-JS/reduced-motion output remains readable. `label` names the page rail. Use `zel new section compose --set-json` to supply complete children, then refine scalar paths. Layers use distinct named places for direct children; use a group to share a place. Root/group scroll settings accept start < end, bounded from/to transforms, optional pin and distance; stages cannot nest and require expressive motion plus wide, viewport-fitting content. Tables require unique columns and matching cells. Prose drops raw HTML, never executes MDX and renders H1 as H2. Galleries retain image links without JavaScript; native disclosures and scrollable carousels retain reading fallbacks. Selectors (segmented or labelled swatches) and explorers (horizontal tabs or vertical lists) share 2–8 finite panels with unique IDs and labels, an optional matching initial ID, subordinate headings, inline body, optional image/facts/CTA; swatches require every colour. Controls enhance sequential no-JS/print output without animation. Stories have 2–8 ordered heading/body/media/CTA scenes; expressive wide layouts pin fitting scenes and silently scrub direct-file video segments. Video start defaults to 0 and must be less than end (both at most 3600 seconds); a poster and label are required. Native controls, all text and links remain in no-JS/print/reading fallbacks. Stories cannot nest inside layers or scroll stages. A section node embeds inline content for feature-grid, pricing-table, stats-band, cta-banner, bento-grid, timeline, team-grid or logo-strip. It requires a label, accepts headingLevel 2–4 (default 2), inherits the composition frame/motion, and cannot nest under layers or scroll stages. Content has no id, motion, background or padding; titleGradient is supported. Embedded grids follow their container width. Limits: 16 logos; 12 feature/bento/timeline items or people; 8 links per person; 24 features per tier; existing 1–4 tiers and 3–5 stats. Named YAML references, other section types, recursive composition and MDX execution remain unsupported.

Preset **product-overview**: Real feature cards, statistics, pricing and an install action in one editable composition. Generate with `zel ns -p product-overview`; add `--out section.yaml` to save. Presets expand into editable YAML, with no runtime dependency on the catalog.

Preset **studio-profile**: A studio introduction with real bento tiles, people, milestones and a logo strip. Generate with `zel ns -p studio-profile`; add `--out section.yaml` to save. Presets expand into editable YAML, with no runtime dependency on the catalog.

Preset **scroll-story**: Ordered image scenes with optional pinning and complete reading fallbacks. Generate with `zel ns -p scroll-story`; add `--out section.yaml` to save. Presets expand into editable YAML, with no runtime dependency on the catalog.

Preset **product-selector**: Labelled product finishes with synchronized illustrations, facts and actions. Generate with `zel ns -p product-selector`; add `--out section.yaml` to save. Presets expand into editable YAML, with no runtime dependency on the catalog.

Preset **feature-explorer**: Keyboard-operable feature tabs with complete reading and print fallbacks. Generate with `zel ns -p feature-explorer`; add `--out section.yaml` to save. Presets expand into editable YAML, with no runtime dependency on the catalog.

Preset **product-hero**: A generous product introduction with a gradient title and call to action. Generate with `zel ns -p product-hero`; add `--out section.yaml` to save. Presets expand into editable YAML, with no runtime dependency on the catalog.

Preset **split-story**: An editorial image and a compact story, with a reversible split layout. Generate with `zel ns -p split-story`; add `--out section.yaml` to save. Presets expand into editable YAML, with no runtime dependency on the catalog.

Preset **feature-cards**: Three equal-height feature cards with theme-aware surfaces. Generate with `zel ns -p feature-cards`; add `--out section.yaml` to save. Presets expand into editable YAML, with no runtime dependency on the catalog.

Preset **media-accordion**: Selectable feature stories with a synchronized illustration and sequential fallbacks. Generate with `zel ns -p media-accordion`; add `--out section.yaml` to save. Presets expand into editable YAML, with no runtime dependency on the catalog.


### `cta-banner`

| field | type | |
| --- | --- | --- |
| `headline` | string | **required** |
| `body` | string |  |
| `command` | string |  |
| `cta` | object { label, href, style } \| list of object { label, href, style } (max 2) |  |

**`cta`**

| field | type | |
| --- | --- | --- |
| `label` | string | **required** |
| `href` | string | **required** |
| `style` | `primary` \| `secondary` \| `ghost` | default `"primary"` |


### `faq`

| field | type | |
| --- | --- | --- |
| `eyebrow` | string |  |
| `heading` | string |  |
| `subhead` | string |  |
| `items` | list of object { question, answer } (min 1) | **required** |

**`items`**

| field | type | |
| --- | --- | --- |
| `question` | string | **required** |
| `answer` | string | **required** |


### `feature-grid`

| field | type | |
| --- | --- | --- |
| `eyebrow` | string |  |
| `heading` | string |  |
| `subhead` | string |  |
| `columns` | `2` \| `3` \| `4` | default `3` |
| `items` | list of object { icon, title, body, href } (min 1) | **required** |

**`items`**

| field | type | |
| --- | --- | --- |
| `icon` | string |  |
| `title` | string | **required** |
| `body` | string |  |
| `href` | string |  |


### `gallery`

| field | type | |
| --- | --- | --- |
| `heading` | string |  |
| `subhead` | string |  |
| `columns` | `2` \| `3` \| `4` | default `3` |
| `lightbox` | boolean | default `true` |
| `items` | list of object { image, alt, caption } (min 2) | **required** |

**`items`**

| field | type | |
| --- | --- | --- |
| `image` | string | **required** |
| `alt` | string | default `""` |
| `caption` | string |  |


### `hero`

| field | type | |
| --- | --- | --- |
| `headline` | string | **required** |
| `subhead` | string |  |
| `badge` | string |  |
| `cta` | list of object { label, href, style } (max 2) | default `[]` |
| `visual` | string |  |
| `visualDark` | string |  |
| `alt` | string |  |
| `visualStyle` | `floating` \| `framed` \| `full-bleed` \| `stage` | default `"floating"` |

**`cta`**

| field | type | |
| --- | --- | --- |
| `label` | string | **required** |
| `href` | string | **required** |
| `style` | `primary` \| `secondary` \| `ghost` | default `"primary"` |


### `hero-split`

| field | type | |
| --- | --- | --- |
| `headline` | string | **required** |
| `subhead` | string |  |
| `badge` | string |  |
| `badgeIcon` | string |  |
| `cta` | list of object { label, href, style } (max 2) | default `[]` |
| `highlights` | list of object { icon, label } (max 4) | default `[]` |
| `media` | `left` \| `right` | default `"right"` |
| `visual` | string |  |
| `terminal` | object { title, body } |  |

**`cta`**

| field | type | |
| --- | --- | --- |
| `label` | string | **required** |
| `href` | string | **required** |
| `style` | `primary` \| `secondary` \| `ghost` | default `"primary"` |

**`highlights`**

| field | type | |
| --- | --- | --- |
| `icon` | string |  |
| `label` | string | **required** |

**`terminal`**

| field | type | |
| --- | --- | --- |
| `title` | string | default `"terminal"` |
| `body` | string | **required** |


### `logo-strip`

| field | type | |
| --- | --- | --- |
| `heading` | string |  |
| `logos` | list of string (min 1) | **required** |


### `markdown-prose`

| field | type | |
| --- | --- | --- |
| `heading` | string |  |
| `body` | string | **required** |


### `matrix`

| field | type | |
| --- | --- | --- |
| `heading` | string |  |
| `subhead` | string |  |
| `eyebrow` | string |  |
| `rowAxis` | string |  |
| `columnAxis` | string |  |
| `columns` | list of object { label } (min 2, max 5) | **required** |
| `rows` | list of object { label, description, cells } (min 2, max 6) | **required** |
| `footnote` | string |  |

**`columns`**

| field | type | |
| --- | --- | --- |
| `label` | string | **required** |

**`rows`**

| field | type | |
| --- | --- | --- |
| `label` | string | **required** |
| `description` | string |  |
| `cells` | list of string (min 2, max 5) | **required** |


### `media-accordion`

| field | type | |
| --- | --- | --- |
| `label` | string | **required** |
| `mediaSide` | `start` \| `end` | default `"end"` |
| `ratio` | `landscape` \| `square` \| `portrait` | default `"landscape"` |
| `fit` | `contain` \| `cover` | default `"contain"` |
| `itemHeadingLevel` | integer | default `3` |
| `items` | list of object { title, body, image, alt, caption } (min 2, max 8) | **required** |
| `eyebrow` | string |  |
| `heading` | string |  |
| `subhead` | string |  |

**`items`**

| field | type | |
| --- | --- | --- |
| `title` | string | **required** |
| `body` | string | **required** |
| `image` | string | **required** |
| `alt` | string | **required** |
| `caption` | string |  |


### `media-panel`

| field | type | |
| --- | --- | --- |
| `heading` | string |  |
| `eyebrow` | string |  |
| `title` | string |  |
| `body` | string |  |
| `image` | string |  |
| `video` | string |  |
| `poster` | string |  |
| `alt` | string | default `""` |
| `align` | `left` \| `center` \| `right` | default `"left"` |
| `tone` | `light` \| `dark` \| `auto` | default `"auto"` |
| `ratio` | `ultrawide` \| `wide` \| `square` \| `portrait` | default `"wide"` |
| `scrim` | number | default `0` |
| `cta` | list of object { label, href, style } (max 2) | default `[]` |
| `href` | string |  |

**`cta`**

| field | type | |
| --- | --- | --- |
| `label` | string | **required** |
| `href` | string | **required** |
| `style` | `primary` \| `secondary` \| `ghost` | default `"primary"` |


### `pricing-table`

| field | type | |
| --- | --- | --- |
| `heading` | string |  |
| `subhead` | string |  |
| `tiers` | list of object { name, price, period, description, features, cta, highlighted } (min 1, max 4) | **required** |

**`tiers`**

| field | type | |
| --- | --- | --- |
| `name` | string | **required** |
| `price` | string | **required** |
| `period` | string |  |
| `description` | string |  |
| `features` | list of string | default `[]` |
| `cta` | object { label, href, style } |  |
| `highlighted` | boolean | default `false` |

**`tiers.cta`**

| field | type | |
| --- | --- | --- |
| `label` | string | **required** |
| `href` | string | **required** |
| `style` | `primary` \| `secondary` \| `ghost` | default `"primary"` |


### `promo-grid`

| field | type | |
| --- | --- | --- |
| `layout` | `overlay` \| `showcase` |  |
| `heading` | string |  |
| `gap` | `none` \| `tight` \| `normal` | default `"normal"` |
| `items` | list of object { eyebrow, title, body, image, video, alt, width, align, focus, tone, scrim, height, links, href } (min 1) | **required** |

**`items`**

| field | type | |
| --- | --- | --- |
| `eyebrow` | string |  |
| `title` | string | **required** |
| `body` | string |  |
| `image` | string |  |
| `video` | string |  |
| `alt` | string | default `""` |
| `width` | `full` \| `half` | default `"full"` |
| `align` | `top` \| `center` \| `bottom` | default `"top"` |
| `focus` | `top` \| `center` \| `bottom` | default `"center"` |
| `tone` | `light` \| `dark` \| `auto` | default `"auto"` |
| `scrim` | number | default `0` |
| `height` | `short` \| `tall` \| `full` | default `"tall"` |
| `links` | list of object { label, href } (max 2) | default `[]` |
| `href` | string |  |

**`items.links`**

| field | type | |
| --- | --- | --- |
| `label` | string | **required** |
| `href` | string | **required** |


### `showcase`

| field | type | |
| --- | --- | --- |
| `eyebrow` | string |  |
| `headline` | string | **required** |
| `body` | string |  |
| `visual` | string |  |
| `cta` | object { label, href, style } |  |

**`cta`**

| field | type | |
| --- | --- | --- |
| `label` | string | **required** |
| `href` | string | **required** |
| `style` | `primary` \| `secondary` \| `ghost` | default `"primary"` |


### `stats-band`

| field | type | |
| --- | --- | --- |
| `heading` | string |  |
| `stats` | list of object { value, label, prefix, suffix } (min 3, max 5) | **required** |

**`stats`**

| field | type | |
| --- | --- | --- |
| `value` | string \| number | **required** |
| `label` | string | **required** |
| `prefix` | string |  |
| `suffix` | string |  |


### `steps-panel`

| field | type | |
| --- | --- | --- |
| `eyebrow` | string |  |
| `heading` | string |  |
| `subhead` | string |  |
| `steps` | list of object { title, body } (min 2, max 12) | **required** |
| `media` | `left` \| `right` | default `"right"` |
| `visual` | string |  |
| `terminal` | object { title, body } |  |
| `diagram` | string |  |
| `caption` | string |  |

**`steps`**

| field | type | |
| --- | --- | --- |
| `title` | string | **required** |
| `body` | string |  |

**`terminal`**

| field | type | |
| --- | --- | --- |
| `title` | string | default `"terminal"` |
| `body` | string | **required** |


### `team-grid`

| field | type | |
| --- | --- | --- |
| `heading` | string |  |
| `subhead` | string |  |
| `columns` | `2` \| `3` \| `4` | default `3` |
| `people` | list of object { name, role, bio, photo, links } (min 1) | **required** |

**`people`**

| field | type | |
| --- | --- | --- |
| `name` | string | **required** |
| `role` | string |  |
| `bio` | string |  |
| `photo` | string |  |
| `links` | list of object { label, href } | default `[]` |

**`people.links`**

| field | type | |
| --- | --- | --- |
| `label` | string | **required** |
| `href` | string | **required** |


### `testimonial`

| field | type | |
| --- | --- | --- |
| `heading` | string |  |
| `quotes` | list of object { quote, author, role, avatar } (min 1, max 5) | **required** |

**`quotes`**

| field | type | |
| --- | --- | --- |
| `quote` | string | **required** |
| `author` | string | **required** |
| `role` | string |  |
| `avatar` | string |  |


### `timeline`

| field | type | |
| --- | --- | --- |
| `heading` | string |  |
| `subhead` | string |  |
| `items` | list of object { date, title, body, image, icon } (min 2) | **required** |

**`items`**

| field | type | |
| --- | --- | --- |
| `date` | string \| number | **required** |
| `title` | string | **required** |
| `body` | string |  |
| `image` | string |  |
| `icon` | string |  |


### `video-embed`

| field | type | |
| --- | --- | --- |
| `heading` | string |  |
| `src` | string | **required** |
| `poster` | string |  |
| `tracks` | list of object { src, kind, srclang, label } (max 8) |  |
| `transcript` | string |  |
| `caption` | string |  |

**`tracks`**

| field | type | |
| --- | --- | --- |
| `src` | string | **required** |
| `kind` | `captions` \| `subtitles` | default `"captions"` |
| `srclang` | string | **required** |
| `label` | string | **required** |


### `zigzag`

| field | type | |
| --- | --- | --- |
| `heading` | string |  |
| `rows` | list of object { title, body, image, align, cta } (min 1) | **required** |

**`rows`**

| field | type | |
| --- | --- | --- |
| `title` | string | **required** |
| `body` | string |  |
| `image` | string |  |
| `align` | `image-right` \| `image-left` | default `"image-right"` |
| `cta` | object { label, href, style } |  |

**`rows.cta`**

| field | type | |
| --- | --- | --- |
| `label` | string | **required** |
| `href` | string | **required** |
| `style` | `primary` \| `secondary` \| `ghost` | default `"primary"` |


## A minimal, complete example

```yaml
# content/site.yaml
name: Acme
theme: cupertino
home: home
```

```yaml
# content/pages.yaml
- name: home
  title: Acme
  description: One sentence about the product.
  layout: landing
  sections: [home/hero]
```

```yaml
# content/sections/home/hero.yaml
type: hero
headline: Ship documentation with the product
subhead: A folder of content, and the site builds itself.
cta:
  - { label: Read the guide, href: /guide, style: primary }
```

```yaml
# content/01-guide/_sidebar.yaml
title: Guide
nav:
  - index
  - quickstart
```

That is a complete site: a landing page and a guide.

## When you are done

Run `zellij check <folder> --deep --strict` to check static references and
MDX syntax and fail on warnings. Then build the site. Checking does not execute
MDX or prove that every component, expression, math formula or diagram renders.
