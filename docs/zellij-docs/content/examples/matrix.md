---
rowAxis: Target
columnAxis: Runs on
columns:
  - Local
  - CI
  - Container
---

::: matrix
## Every target, every build mode
The two choices are independent, which is the point a list of six bullets cannot make.

### static
::cells `zel build docs --out dist` | Committed workflow runs the same command. | Served by any web server image.
A directory of files.

### image
::cells Needs a runtime — `zel doctor` says which. | Built and pushed by the pipeline. | The output *is* the container.
A container that serves itself.
::footnote Both rows read the same content folder. Nothing about the content changes when the target does.
:::
