import { expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { compileMDX } from 'next-mdx-remote/rsc';
import { renderToStaticMarkup } from 'react-dom/server';
import presets from '../content/markdown-presets.json';
import { compilePreview } from '../content/document-preview';
import { documentTree } from '../offline/document';
import { mdxComponents } from './components';
import { mdxOptions } from './pipeline';
import { previewSource } from './remark-document-previews';
import { encode } from '../offline/encode';
import { decodeNode } from '../offline/decode';
import { setFileLocation } from '../offline/location';

it('compiles the public gallery and covers every registered Markdown preset', async () => {
  const root = '../../../docs/zellij-docs/content/03-sections/gallery/';
  const index = readFileSync(root + 'index.mdx', 'utf8');
  const covered = new Set<string>();
  for (const file of readdirSync(root).filter(name => name.endsWith('.mdx') && name !== 'index.mdx')) {
    expect(index).toContain('](/sections/gallery/' + file.slice(0, -4) + ')');
    const page = readFileSync(root + file, 'utf8');
    const source = page.match(/<DocumentPreview>\s+```md [^\n]+\n([\s\S]+?)\n```\s+<\/DocumentPreview>/)?.[1];
    expect(source, file).toBeDefined();
    await compilePreview(source!, href => {
      // The source tab is a copyable, standalone document. Check hidden
      // swatches, print frames and caption tracks as well as the first image.
      const asset = decodeURIComponent(href.replace(/^\/_zellij\//, ''));
      expect(asset, file).toMatch(/^assets\//);
      expect(statSync(root + '../../' + asset).isFile(), file + ': ' + asset).toBe(true);
    });
    const opening = source!.match(/^::: (.+)$/m)![1]!.split(/ \w+=/)[0]!;
    covered.add(opening);
  }
  expect([...covered].sort()).toEqual(presets.map(p => p.name).sort());
}, 30000);

it('renders a live document and a copyable source tab from a single literal Markdown fence', async () => {
  const guide = readFileSync('../../../docs/zellij-docs/content/03-sections/authoring.mdx', 'utf8');
  const source = guide.match(/<DocumentPreview>\n\n```md title=[\s\S]+?<\/DocumentPreview>/)![0];
  const { content } = await compileMDX({ source, components: mdxComponents(), options: await mdxOptions() });
  setFileLocation({ route: '/guide', routes: ['/guide'], basePath: '' });
  const html = renderToStaticMarkup(decodeNode(await encode(content)));
  expect(html).toContain('data-variant="document"');
  expect(html).toContain('Markdown source');
  expect(html).toContain('data-stage="reveal"');
  expect(html).toContain('data-layout="showcase"');
  expect(html).toContain('../_zellij/assets/editorial/valley.webp');
  expect(html).toContain('Copy code to clipboard');
  expect(html.match(/id="at-the-ridge"/g)).toHaveLength(1);
}, 30000);

it('checks the same anchors, labelled artwork and mobile variants as the document compiler', async () => {
  const raw = [
    '---',
    'presentation:',
    '  layout: showcase',
    '  images:',
    '    assets/wide.jpg:',
    '      mobile: assets/portrait.jpg',
    '---',
    '::: story portal',
    '## Wide view',
    '![Vista :: assets/wide.jpg]',
    '',
    '[Top :: #wide-view]',
    ':::',
  ].join('\n');
  const files: string[] = [];
  const { tree } = await compilePreview(raw, (value) => files.push(value));
  expect(files).toEqual(['/_zellij/assets/wide.jpg', '/_zellij/assets/portrait.jpg']);
  expect(JSON.stringify(tree)).toContain('portrait.jpg');
  await expect(compilePreview(raw.replace('#wide-view', '#gone'))).rejects.toThrow('Missing fragment');
  await expect(compilePreview(raw.replace('assets/portrait.jpg', 'assets/../secret.jpg'))).rejects.toThrow(
    'local image',
  );
});

it('keeps document previews restricted to a single Markdown fence in a guide', async () => {
  const code = { type: 'code', lang: 'md', value: '# Demo' };
  expect(previewSource({ children: [code] })).toBe('# Demo');
  for (const input of [
    { children: [] },
    { children: [code, code] },
    { children: [{ ...code, lang: 'js' }] },
    { children: [code], attributes: [{}] },
  ])
    expect(() => previewSource(input)).toThrow(/one Markdown/);
  await expect(compilePreview('{process.exit(1)}')).rejects.toThrow(/Expressions/);
  await expect(
    documentTree('demo.md', '<DocumentPreview>\n\n```md\n# Demo\n```\n\n</DocumentPreview>'),
  ).rejects.toThrow(/built-in/);
});
