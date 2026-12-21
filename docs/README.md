# Working on the Zellij documentation

Edit [zellij-docs/content](zellij-docs/content). The product site, its local previews
and the documentation workflow all read this folder. Start with the
[guide](zellij-docs/content/01-guide), [CLI reference](zellij-docs/content/02-cli)
or [section reference](zellij-docs/content/03-sections), including the
[interactive gallery](zellij-docs/content/03-sections/gallery). Edit
[menu.yaml](zellij-docs/content/menu.yaml) for the top bar and each guide's
`_sidebar.yaml` for its table of contents.

## Review a change

Run these commands from the repository root with the Node version in
[.nvmrc](../.nvmrc). Install dependencies once with `npm ci`.
The root npm workspace shares one lockfile and `node_modules/` across the
engine, documentation app, artwork tools and browser tests.
These siblings resolve packages from the root. A Rust-only CLI build uses
Cargo and does not require this install.

| Goal | Command | Where to look |
| --- | --- | --- |
| Build a double-click preview | `npm run docs:preview` | Open `docs/zellij-docs/site/index.html` |
| Edit with live reload | `npm run dev:docs` | Visit [localhost on port 4320](http://localhost:4320) |
| Build the hosted site | `npm run docs:export` | The static Next.js export is in `docs/zellij-docs/out/` |
| Check the hosted export | `node engine/scripts/check-docs-preservation.mjs` | The report covers existing routes, bookmarks, assets and browser errors |

Run `npm run build -w @shebka/zellij` before the first development session.
Both build commands compile the engine from this checkout. The browser check
requires Playwright Chromium. These commands do not publish anything.
Treat `site/`, `out/`, `.next/`, `.build/` and `public/_zellij/` as disposable
output. Keep original media under `content/assets/`. The explicit
`npm run assets -w @shebka/zellij-docs` command regenerates brand artwork and
may change tracked files.

## Local review chapters

A review guide can live in `content/local-only/` with its own `_sidebar.yaml`.
Put its media in `content/assets/local-only/`. The renderer appends links to matching
drawer groups and prepends new top-level items from `content/menu.local.yaml` to the explicit menu, using the same
syntax as `menu.yaml`. These paths are excluded from Git and the Docker
context. Both local builds include those chapters, so keep their output
local as well. The [publication workflow](../.github/workflows/docs.yml)
builds from a clean checkout. See the [deployment guide](specs/zellij-docs-deployment.md)
for publication and rollback.

## Other material

| Directory | Contents |
| --- | --- |
| `examples/` | Optional local sites, excluded from Git, npm workspaces and Docker builds |
| [specs](specs) | Design decisions, audit history and release evidence |
| [tests/page-studies](tests/page-studies) | Single-page Markdown fixtures and browser checks |
| [ZELLIJ_CONTEXT.md](ZELLIJ_CONTEXT.md) | Architecture, implementation history and current paths |
| [../cli/templates](../cli/templates) | Templates used by `zel create` |
