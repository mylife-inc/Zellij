::: code-cards
## Three ways to put it somewhere
::eyebrow Deployment
Each one is the same content folder. What differs is the file you commit to make it happen.

### A directory of files
::eyebrow Static
Any host that serves files. Netlify, Cloudflare Pages, S3, a web server.

```code .github/workflows/docs.yml
- run: zel build docs --out dist
- uses: nwtgck/actions-netlify@v3
  with:
    publish-dir: dist
```

### An image that serves itself
::eyebrow Container
::options featured=true
For a platform that runs containers rather than hosting files.

```code .github/workflows/image.yml
- run: zel build docs --target image \
         --tag ghcr.io/acme/docs:$GITHUB_SHA
- run: docker push ghcr.io/acme/docs:$GITHUB_SHA
```

### A Next.js app you own
::eyebrow Wrapper
When you want your own routes beside the generated ones.

```code package.json
{
  "scripts": {
    "build": "zellij prepare && next build"
  }
}
```
::footnote `zel ci init` writes whichever of these you pick, so the snippets are what you end up with rather than what you have to type.
:::
