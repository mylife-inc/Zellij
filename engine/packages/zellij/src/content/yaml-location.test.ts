import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { expect, it } from 'vitest';
import { documentTree } from '../offline/document';
import { FolderContentSource } from './folder-source';
import { yamlLocation } from './yaml-location';

it('uses original source lines for nested lists, front matter, Unicode and CRLF', () => {
  const locate = yamlLocation('guide.mdx', '\uFEFF---yaml\r\ntitle: 音\r\nnav:\r\n  - label: 日本\r\n    id: 7\r\n---\r\n# Heading');
  expect(locate(['nav', 0, 'id'])).toBe('guide.mdx:5:9');
  expect(locate(['nav', 0, 'missing'])).toBeUndefined();
  expect(yamlLocation('guide.md', '# Hi\n---\nkey: 1\n---')(['key'])).toBeUndefined();
  expect(yamlLocation('x.yaml', 'rows: [[1, 2]]')(['rows', 0, 'title'])).toBeUndefined();
});

it('points to authored values in a YAML preset, list, prose file and standalone front matter', async () => {
  for (const [file, raw, position] of [
    ['chapter.yml', 'preset: hero\ntitle: Good\nextra: 5', '3:8'],
    ['chapter.yaml', 'preset: grid\ntitle: Kit\ncolumns: 9', '3:10: columns'],
    ['chapter.yaml', '- preset: hero\n  title: Kit\n- preset: missing\n  title: Kit', '3:11: [1].preset'],
    ['chapter.yaml', 'type: markdown-prose\nbody: 123', '2:7'],
    ['chapter.md', '---\npresentation:\n  mode: wrong\n---\n# Title', '3:9'],
  ] as const) await expect(documentTree(file, raw)).rejects.toThrow(file + ':' + position);
});

it('reports the file and invalid value in site settings and referenced section files', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'zel-location-'));
  try {
    const site = new FolderContentSource({ contentDir: dir });
    await writeFile(path.join(dir, 'site.yaml'), 'name: Test\ntheme: missing\n');
    await expect(site.loadSiteConfig()).rejects.toThrow('site.yaml:2:8');
    await mkdir(path.join(dir, 'sections'));
    await writeFile(path.join(dir, 'pages.yaml'), '- name: home\n  sections: [kit]\n');
    await writeFile(path.join(dir, 'sections/kit.yaml'), 'feature-grid: Kit\ncolumns: 10\nitems:\n  - [pen, Write, Notes]\n');
    await expect(site.listPages()).rejects.toThrow('sections/kit.yaml:2:10');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

it('locates nested blocks and literal bodies through the standalone rich and print paths', async () => {
  for (const print of [undefined, 'unused']) {
    for (const [file, raw, position] of [
      ['test.yml', '- preset: hero\n  title: Intro\n- preset: section\n  body: |\n    ::: grid columns=2\n    ## Title\n    ::cell span=3\n    Bad\n    :::', '7:5'],
      ['test.yaml', 'type: markdown-prose\nheading: Read\nbody: |\n  Text.\n\n  [Missing](/absent)', '6:3'],
      ['test.mdx', '---\ntitle: Sample\n---\n::: hero\n## Title\n::actions [Missing :: /absent]\n:::', '6:11'],
      ['test.yaml', 'preset: grid\ntitle: Read\nitems:\n  - [One, Fine]\n  - [Two, "[Missing](/lost)"]', '5:11'],
    ] as const) await expect(documentTree(file, raw, print)).rejects.toThrow(file + ':' + position);
  }
  await expect(documentTree('a.md', '# Read\n::: hero\n## Hello\n[Go :: #absent]\n:::'))
    .rejects.toThrow('a.md:4:1: Missing fragment #absent');
}, 30000);

it('locates tuple cells, page references, compact rows and heading options without guessing omitted fields', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'zel-position-'));
  try {
    await mkdir(path.join(dir, 'sections'));
    const pages = path.join(dir, 'pages.yaml');
    const file = path.join(dir, 'sections/kit.yaml');
    const load = () => new FolderContentSource({ contentDir: dir }).listPages();
    await writeFile(pages, 'pages:\n  - name: home\n    sections: [kit]\n');
    await expect(load()).rejects.toThrow('pages.yaml:3:16');
    await writeFile(file, 'feature-grid: Kit\nitems:\n  - [pen, 123, Notes]\n');
    await expect(load()).rejects.toThrow('sections/kit.yaml:3:11: items[0].title');
    await writeFile(file, 'feature-grid: Kit\nitems:\n  - [pen]\n');
    await expect(load()).rejects.toThrow('· items[0].title:');
    await rm(file);
    await writeFile(path.join(dir, 'sections/kit.md'), '---\nid: sample\n---\n\n::: feature-grid columns=12\n- pen | Write | Notes\n:::');
    await expect(load()).rejects.toThrow('sections/kit.md:5:1: columns');
    await writeFile(pages, 'pages:\n  - name: home\n    sections:\n      - section: kit\n        padding: invalid\n');
    await expect(load()).rejects.toThrow('pages.yaml:5:18');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
