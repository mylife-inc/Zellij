import { CampaignClip } from '../sections/components/campaign-clip';
import { lstat, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Fragment, jsx, jsxs } from 'react/jsx-runtime';
import { renderToString, renderToStaticMarkup } from 'react-dom/server';
import { toJsxRuntime } from 'hast-util-to-jsx-runtime';
import { siteConfigSchema } from '../config/schema';
import { emitThemeCss } from '../themes/emit';
import { fontVariables } from '../themes/fonts';
import { mdxComponents } from '../mdx/components';
import { documentAssets, documentResources } from './document-assets';
import { encode } from './encode';
import { decodeNode, jsonForScript, type Wire } from './decode';
import { setFileLocation } from './location';
import { documentMarkup } from './document-markup';

export function documentTree(file: string, raw: string, print?: string) {
  return documentMarkup(file, raw, documentAssets(path.dirname(file), print), !!print);
}

export async function compileDocument(file: string, format: string, work: string, bundle: string) {
  if (!['html', 'pdf'].includes(format)) throw new Error('Expected html or pdf.');
  const stat = await lstat(file);
  if (!stat.isFile() || stat.size > 4 * 1024 * 1024) throw new Error('Expected a document of at most 4 MiB.');
  const raw = new TextDecoder('utf-8', { fatal: true }).decode(await readFile(file));
  const print = format === 'pdf' ? path.join(work, 'print', 'content') : undefined;
  if (print) await mkdir(path.join(print, 'assets'), { recursive: true });
  const result = await documentTree(file, raw, print).catch((error) => {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(reason.startsWith(file) ? reason : file + ': ' + reason);
  });
  if (print && result.body !== undefined) {
    await writeFile(
      path.join(print, '..', 'zel.yaml'),
      JSON.stringify({
        version: 1,
        renderer: 'portable',
        markdown: { math: true },
        // Manifest validation requires an author. The document template omits
        // author metadata and front matter entirely.
        book: {
          version: 1,
          title: result.name,
          authors: ['Anonymous'],
          chapters: [{ id: 'document', source: 'document.md' }],
        },
      }),
    );
    await writeFile(path.join(print, 'document.md'), result.body);
    return;
  }
  if (!result.tree) throw new Error('Missing document tree.');
  const { layout, theme: chosenTheme, mode } = result.presentation;
  const config = siteConfigSchema.parse({ name: result.name, theme: chosenTheme, mode });
  const location = { route: '/', routes: ['/'], basePath: '', target: 'file' as const };
  setFileLocation(location);
  const body = toJsxRuntime(result.tree, { Fragment, jsx, jsxs, components: { ...mdxComponents(), CampaignClip } });
  const media = new Map<number, [string, Wire]>();
  const tree = await encode(
    <main className="zellij-prose zel-document" data-layout={layout} data-campaign={result.presentation.campaign || undefined}>
      {body}
    </main>,
    undefined, media,
  );
  const rendered = renderToString(
    <div id="zellij-file-root" style={{ display: 'contents' }}>
      {decodeNode(tree)}
    </div>,
    { identifierPrefix: 'zel-file-' },
  );
  // Interactive panels can defer rendering a child. Retain the original
  // source in the payload unless the element actually exists in the HTML.
  for (const match of rendered.matchAll(/ data-zel-media="(\d+)"/g)) {
    const id = Number(match[1]);
    const src = media.get(id);
    if (src) src[1] = ['m', id];
  }
  const theme = emitThemeCss(config);
  const { css, runtime, notices } = await documentResources(bundle, theme);
  const head = renderToStaticMarkup(
    <html
      lang={config.language}
      dir={config.direction}
      className={fontVariables}
      data-zellij-theme={config.theme}
      data-zellij-mode={config.mode}
      data-zellij-motion={config.motion}
    >
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{result.name}</title>
      </head>
      <body />
    </html>,
  ).split('</head>')[0]!;
  const style =
    css +
    '\n' +
    theme +
    '\n.zel-document{max-width:74rem;margin-inline:auto;padding:clamp(1rem,5vw,5rem);overflow-wrap:anywhere}';
  const html =
    '<!DOCTYPE html>' +
    head +
    '<style>' +
    style.replace(/<\/style/gi, '<\\/style') +
    '</style></head><body>' +
    rendered +
    '<script type="application/json" id="zellij-file-page">' +
    jsonForScript({ location, tree, diagrams: false }) +
    '</script><script type="application/json" id="zellij-notices">' +
    jsonForScript(notices) +
    '</script><script>' +
    runtime.replace(/<\/script/gi, '<\\/script') +
    '</script></body></html>';
  await writeFile(path.join(work, 'document.html'), html);
}
