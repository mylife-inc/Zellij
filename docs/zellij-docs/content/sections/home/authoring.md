---
id: authoring
---

::: steps-panel
## A website you can take offline.
Start with a template. Edit the files you already know.

### Create your site
Install `zel` and run the first command. The template includes a home page, navigation, sample guides and artwork.

### Make it yours
Edit Markdown and YAML in `my-site/content/`. Run `zel check` to catch mistakes before you publish.

### Double-click to read
Run `zel build`, then open `site/index.html`. Share the whole `site/` folder so images, navigation and search travel together.

```terminal Terminal
zel create my-site -t product-launch
cd my-site
zel check
zel build
```
::caption The first build or check can download the renderer. Once cached, run `zel build --offline` without a connection.
:::
