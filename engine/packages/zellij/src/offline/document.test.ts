import { expect, it } from 'vitest';
import { readFile, writeFile, mkdtemp, rm, mkdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { documentTree } from './document';
import { compileSectionSource } from '../content/section-authoring';
import { documentAssets } from './document-assets';

const chapter = [
  '# Field notes',
  '::: hero glow',
  '## Listen',
  '::actions [Compare :: #results]',
  ':::',
  '::: section',
  '::behavior select=one controls=tabs',
  '## Position',
  '### Ridge',
  'Loud.',
  '### Valley',
  'Quiet.',
  ':::',
  '::: benchmark unit=fps',
  '## Results',
  '',
  '| Size | Scene | Red | Blue |',
  '| --- | --- | --- | --- |',
  '| 4K | Night | 32 | 64 |',
  '| HD | Day | 144 | 240 |',
  ':::',
].join('\n');

it('keeps all selections and original table rows in reading order', async () => {
  const print = (await documentTree('notes.md', chapter, 'unused')).body!;
  expect(print).toMatch(/\[Compare\]\(#results\)[\s\S]+Ridge[\s\S]+Loud[\s\S]+Valley[\s\S]+Quiet/);
  expect(print).toContain('| 4K | Night | 32 | 64 |');
  expect(print).toContain('| HD | Day | 144 | 240 |');
  expect(print).toContain('Unit: fps');
  expect(print).not.toMatch(/:::|::actions|::behavior|<Section/);
  const { tree } = await documentTree('notes.md', chapter);
  expect(JSON.stringify(tree)).toContain('SectionSwitch');
  expect(JSON.stringify(tree)).toContain('BenchmarkChart');
}, 30000);

it('validates the whole interactive guide for both reading and rich output', async () => {
  const raw = await readFile('../../../docs/zellij-docs/content/03-sections/interactive.mdx', 'utf8');
  const examples = Array.from(raw.matchAll(/^```mdx?\n([\s\S]*?)\n```/gm), (m) => m[1]!);
  expect(examples.length).toBe(34);
  for (const source of examples) {
    const text = await compileSectionSource(source, 'guide.mdx', source, 'reading');
    expect(text).not.toMatch(/^(?::::|::|@|<[A-Z])/m);
    for (const heading of source.match(/^#+ .+$/gm) ?? []) expect(text).toContain(heading);
    expect(text.match(/!\[/g)?.length).toBe(source.match(/!\[/g)?.length);
  }
  const sample =
    examples.join('\n\n') + '\n\n## Method\n\n## Film transcript\n\n## Gain\n\n## Find a control';
  const result = await documentTree('../../../docs/zellij-docs/content/test.mdx', sample);
  expect(result.tree).toBeDefined();
}, 30000);

it('assembles the product page using the standalone component and asset checks', async () => {
  const root = '../../../docs/zellij-docs/content';
  const guide = await readFile(root + '/03-sections/products.mdx', 'utf8');
  const blocks = Array.from(guide.matchAll(/^```md\n([\s\S]*?)\n```/gm), (m) => m[1]!).filter(
    (source) => source.startsWith('::: ') && source.endsWith('\n:::'),
  );
  expect(blocks).toHaveLength(14);
  const result = await documentTree(root + '/products.md', blocks.join('\n\n'));
  expect(JSON.stringify(result.tree)).toContain('SectionCollection');
}, 30000);

it('accepts one strict YAML prose document and preserves literal examples', async () => {
  const { name, body } = await documentTree(
    'story.yml',
    'type: markdown-prose\nheading: Journal\nbody: |\n  @hero glow\n  ## Quiet\n  @end',
    'unused',
  );
  expect(name).toBe('Journal');
  expect(body).toContain('## Quiet');
  const code = '```mdx\n::: hero glow\n{alert("no")}\n:::\n```';
  expect((await documentTree('x.md', code, 'unused')).body).toBe(code);
  await expect(documentTree('zel.yaml', 'version: 1\nrenderer: portable')).rejects.toThrow();
  await expect(documentTree('notes.yml', 'type: markdown-prose\nbody: Text\nextra: 1')).rejects.toThrow();
  await expect(documentTree('x.md', '::: grid columns=2\n## Empty\n:::', 'unused')).rejects.toThrow(
    /grid needs/,
  );
});

it.each([
  '{process.cwd()}',
  'import x from "./demo.js"\n\n# Hello',
  'export const x = 2',
  '<script>alert(1)</script>',
  '<div onClick="exec" />',
  '<div {...x} />',
  '[Jump](javascript:bad)',
  '[Next](page.md)',
  '[Oops](#absent)',
  '![remote](https://example.com/a.png)',
  '![local](../sample.png)',
  '![local](%2e%2e/sample.png)',
  '![local](C:/sample.png)',
  '![local](/sample.png)',
  '![invalid](file.txt)',
  '```mermaid\nfoo\n```',
])('rejects unsafe or unavailable standalone content %s', async (input) => {
  await expect(documentTree('chapter.mdx', input)).rejects.toThrow();
});

it('stages only referenced images and leaves the source alone', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'doc-'));
  try {
    const print = path.join(root, 'print');
    await mkdir(path.join(print, 'assets'), { recursive: true });
    await writeFile(path.join(root, 'one image.png'), 'PNG test');
    const image = '![Drawing](one%20image.png)';
    const html = await documentTree(path.join(root, 'doc.md'), image);
    expect(JSON.stringify(html.tree)).toContain('data:image/png;base64,');
    const pdf = await documentTree(path.join(root, 'doc.md'), image, print);
    expect(pdf.body).toBe('![Drawing](assets/figure-0.png)');
    expect(await readFile(path.join(print, 'assets/figure-0.png'), 'utf8')).toBe('PNG test');
    await expect(documentAssets(root, print)('unsupported.svg')).rejects.toThrow(/PNG or JPEG/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

it('builds a responsive product page using checked local artwork and navigation', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'zel-products-'));
  try {
    await writeFile(path.join(dir, 'wide.jpg'), 'wide image');
    await writeFile(path.join(dir, 'small.jpg'), 'phone crop');
    const raw = `---
presentation:
  layout: showcase
  theme: cupertino
  mode: light
  navigation: true
  images:
    wide.jpg:
      mobile: small.jpg
      ink: light
      colors: { Ink: "#182233" }
---
::: section
[Home :: #start] [Models :: #start]
:::

# Start

![Wide :: wide.jpg]
`;
    const file = path.join(dir, 'kit.md');
    const page = await documentTree(file, raw);
    expect(page.presentation).toMatchObject({ layout: 'showcase', theme: 'cupertino', mode: 'light' });
    const tree = JSON.stringify(page.tree);
    for (const key of [
      '"nav"',
      '"picture"',
      'dataInk',
      'zel-palette',
      'srcSet',
      Buffer.from('phone crop').toString('base64'),
    ])
      expect(tree).toContain(key);
    await writeFile(path.join(dir, 'intro.mp4'), 'wide clip');
    await writeFile(path.join(dir, 'intro.webm'), 'narrow clip');
    const campaign = raw.replace('layout: showcase', 'layout: showcase\n  campaign: true')
      .replace('ink: light', 'ink: light\n      copy: split\n      clip: intro.mp4\n      mobileClip: intro.webm');
    const animated = JSON.stringify((await documentTree(file, campaign)).tree);
    for (const key of ['CampaignClip', 'dataCopy', 'data:video/mp4;base64,', 'data:video/webm;base64,'])
      expect(animated).toContain(key);
    await expect(documentTree(file, campaign.replace('campaign: true', 'campaign: false'))).rejects.toThrow(/campaign: true/);
    await expect(documentTree(file, campaign.replace('layout: showcase', 'layout: article'))).rejects.toThrow(/layout: showcase/);
    await expect(documentTree(file, campaign.replace('clip: intro.mp4', ''))).rejects.toThrow(/requires a clip/);
    for (const bad of ['../intro.mp4', 'https://example.com/intro.mp4', 'wide.jpg'])
      await expect(documentTree(file, campaign.replace('intro.mp4', bad))).rejects.toThrow(/local video/);
    await expect(documentTree(file, raw.replace('small.jpg', '../small.jpg'))).rejects.toThrow(/local image/);
    await expect(documentTree(file, raw.replace('#182233', 'url(no)'))).rejects.toThrow();
    await expect(documentTree(file, raw.replace('wide.jpg:', 'missing.jpg:'))).rejects.toThrow(
      /No Markdown image/,
    );
    await expect(documentTree(file, raw.replace('[Home :: #start]', 'Text'))).rejects.toThrow(
      /paragraph of links/,
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

it('links sibling HTML documents without allowing local file or directory paths', async () => {
  const { tree } = await documentTree('index.md', '[Next :: chapter-2.html#intro]');
  expect(JSON.stringify(tree)).toContain('chapter-2.html#intro');
  for (const url of ['../notes.html', 'files/index.html', 'file:///a.html', 'chapter.md', 'a%2fb.html', 'a.html?x']) {
    await expect(documentTree('index.md', '[Next](' + url + ')')).rejects.toThrow(/external link/);
  }
  await expect(documentTree('book.md', '[Next](chapter.html)', 'unused')).rejects.toThrow(/external link/);
});
