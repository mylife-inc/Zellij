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
