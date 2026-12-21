# Product page regression tests

[Field Notes](immersive.md) is one Markdown file that combines a scrolling
cover, a captioned film, an editorial gallery, a layered diagram and a
sequence of product views. Its source is also used in the
[immersive stories guide](../../zellij-docs/content/03-sections/immersive.mdx).

From the repository root, use a matching development CLI and offline
renderer with Playwright Chromium and WebKit installed.

```sh
node docs/tests/page-studies/check.mjs
```

Set `ZEL` to the absolute path to another development binary if needed.
The runner copies the source and repository artwork to `generated/` and
runs `zel html` there. Open `generated/immersive.html` directly to explore
the result. To check an existing standalone file with the same patterns,
pass its path as the first argument.

The checks block HTTP requests and cover forward and reverse scrolling,
video seeking, a reader-controlled fallback, narrow screens, reduced
motion, print and a no-script load. The engine tests also compile the
guide's three spellings and check its reading order.

For the related product catalog, see
[the single-document tests](../../../engine/scripts/check-single-document.mjs)
and [the product interaction checks](../../../engine/scripts/check-product-presets.mjs).
Keep local inputs in the ignored `private/` directory. Only use
repository-owned examples for shared regression fixtures.
