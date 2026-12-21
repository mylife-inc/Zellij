import { mkdtemp, readdir, readFile, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { parse, stringify } from 'yaml';
import { expect, it } from 'vitest';
import { FolderContentSource } from './folder-source';
import catalog from './markdown-presets.json';
import { compileSectionSource } from './section-authoring';
import { presetYaml } from './preset-yaml';
import { documentTree } from '../offline/document';

const sample = `- preset: hero glow
  title: Field notes
  actions: "[Choose a location :: #location]"
- preset: selector
  title: Location
  items:
    - [Ridge, Record the wind.]
    - [Valley, Listen for an echo.]`;
const md = `::: hero glow
## Field notes
::actions [Choose a location :: #location]
:::

::: selector
## Location
### Ridge
Record the wind.
### Valley
Listen for an echo.
:::`;

it('keeps one checked representation for YAML, portable reading order and interactive HTML', async () => {
  const file = 'locations.yaml';
  expect(presetYaml(file, parse(sample))?.content).toBe(md);
  expect((await documentTree(file, sample)).tree).toEqual((await documentTree('test.md', md)).tree);
  const book = await documentTree(file, sample, 'unused');
  expect(book.body).toEqual((await documentTree('test.md', md, 'unused')).body);
  expect(book.body).toMatch(/Ridge[\s\S]*Valley/);
  expect(book.name).toBe('Field notes');
}, 30_000);

it('compiles every gallery preset through a YAML body, including advanced cues and nested blocks', async () => {
  const dir = '../../../docs/zellij-docs/content/03-sections/gallery';
  const seen = new Set<string>();
  for (const file of await readdir(dir)) {
    if (!file.endsWith('.mdx')) continue;
    const raw = await readFile(path.join(dir, file), 'utf8');
    const source = /^```md title=.*\n([\s\S]*?)\n```/m.exec(raw)?.[1];
    if (!source) continue;
    const document = source.split('\n---\n').at(-1)!.trim();
    const rows = document.split('\n');
    const first = rows.shift()!.slice(4);
    const preset = first.replace(/ (columns|unit)=.+$/, '');
    let depth = 1;
    const end = rows.findIndex(row => {
      if (row.startsWith('::: ')) depth++;
      if (row === ':::') depth--;
      return depth === 0;
    });
    const options = first.includes('columns=') ? { columns: Number(first.split('=')[1]) }
      : first.includes('unit=') ? { unit: first.split('=')[1] } : {};
    const yaml = stringify({ preset, ...options, body: rows.slice(0, end).join('\n') });
    const block = presetYaml(file, parse(yaml))!;
    const converted = [block.content, ...rows.slice(end + 1)].join('\n');
    expect(await compileSectionSource(converted, file), file).toEqual(await compileSectionSource(document, file));
    seen.add(preset);
  }
  expect([...seen].sort()).toEqual(catalog.map(p => p.name).sort());
}, 30_000);

it('loads the same file as a named site section and a paired documentation example', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'zel-universal-'));
  try {
    for (const sub of ['examples', 'sections']) {
      await mkdir(path.join(dir, sub));
      await writeFile(path.join(dir, sub, 'kit.yaml'), sample);
    }
    await writeFile(path.join(dir, 'examples/kit.md'), md);
    await writeFile(path.join(dir, 'pages.yaml'), '- { name: home, title: Welcome, sections: [kit] }');
    const site = new FolderContentSource({ contentDir: dir });
    const [example] = await site.listExamples();
    expect(example!.markdown).toBe(md);
    const pages = await site.listPages();
    expect(JSON.stringify(pages)).toContain('SectionSwitch');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

it('rejects misspelled presets and fields, non-literal settings and invalid actions or content', async () => {
  for (const input of [
    'preset: missing\ntitle: Hi', 'preset: hero\nextra: 3\ntitle: Hi',
    'preset: grid\ncolumns: 9\ntitle: Hi', 'preset: hero\ntitle: "Hi\\n:::"',
    'preset: grid\ntitle: Hi', 'preset: selector\ntitle: Hi\nitems: [[Blank]]',
    'preset: hero\ntitle: Hi\nactions: "[Read :: javascript:oops]"',
    'preset: hero\ntitle: Hi\nbehavior: motion=spin',
    'preset: hero\ntitle: Hi\nbody: "{process.exit()}"',
  ]) await expect(documentTree('bad.yml', input), input).rejects.toThrow();
});
