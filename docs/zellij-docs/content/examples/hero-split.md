::: hero-split gradient
::badge :folder-tree: One folder in, one site out
## Plain text in. *A site worth showing people out.*

Point the engine at a folder of YAML and Markdown. It builds the marketing pages and the documentation together, from one theme, as one deployment.

::actions [Get started :: /guide/quickstart] [See every section :: /sections]
::highlights :file-text: YAML and Markdown | :palette: Seventeen themes | :terminal: One command

```terminal
$ zel new docs my-site
✓ Wrote 8 files — no container needed

$ zel dev my-site
✓ Content valid — 2 pages, 1 guide
✓ Serving on http://localhost:3000

$ zel build my-site --out dist
✓ Built static — 5 routes, 1.2 MB
```
:::
