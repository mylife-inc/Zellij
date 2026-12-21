::: steps-panel
## Four commands, and a folder that explains itself
The steps say what you run. The panel says what you end up with, so the two can be checked against each other without leaving the section.

### Write the folder
`zel new docs my-site` puts eight files on disk — identity, a menu, a page and a guide. It writes files and exits; nothing is started.

### Watch it while you edit
`zel dev my-site` mounts the folder into the engine and serves it. Every save is on screen before you have switched windows.

### Check before you build
`zel check my-site` reads the whole folder and reports what is wrong with it, in about a second, without starting the application.

### Build what you deploy
`zel build my-site` produces either a directory of static files or a container image, from the same content.

```terminal my-site
my-site/
├── site.yaml               ← identity and theme
├── menu.yaml               ← the bar
├── pages.yaml              ← pages, as section lists
├── sections/
│   └── home/hero.yaml      ← one band of content
└── 01-guide/
    ├── _sidebar.yaml       ← order and grouping
    └── index.mdx           ← a page
```
::caption Nothing about the site lives outside this folder, which is why it travels between a laptop, a pipeline and a container unchanged.
:::
