import { readFileSync } from 'node:fs';
import { it, expect } from 'vitest';
import { compileSectionSource } from './section-authoring';
import { parseBlocks, presetCatalog, type MarkdownPreset } from './section-blocks';
import { sectionLines } from './section-source';
import { mdxToText } from '../search/build-index';
import { readHeadings } from '../mdx/headings';
import catalog from './markdown-presets.json';

const page = readFileSync('../../../docs/zellij-docs/content/03-sections/products.mdx', 'utf8');
const examples = [...page.matchAll(/^```mdx?\n([\s\S]*?)\n```/gm)].map((m) => m[1]!);
const compile = (value: string) => compileSectionSource(value, 'products.mdx');

it('checks every live example against all three spellings and its expanded defaults', async () => {
  expect(examples.length).toBe(14 * 4);
  for (let i = 0; i < examples.length; i += 4) {
    const [colon, at, mdx, base] = examples.slice(i, i + 4) as [string, string, string, string];
    const out = await compile(colon);
    expect(await compile(at), colon).toBe(out);
    expect(await compile(mdx), colon).toBe(out);
    const explicit = await compile(colon.replace(/^.+/, base));
    const normalized = (value: string) => value.replace(/data-preset="\w+"/, '');
    expect(normalized(explicit), base).toBe(normalized(out));
    // Source offsets change with the length of the preset name.
    const identity = (text: string) => readHeadings(text).map(({ id, depth, text }) => ({ id, depth, text }));
    expect(identity(explicit)).toEqual(identity(out));
    expect(mdxToText(explicit)).toBe(mdxToText(out));
    const reading = await compileSectionSource(colon, 'products.md', colon, 'reading');
    expect(reading).not.toMatch(/^::/m);
    expect(reading.match(/^#+ .+/gm)).toEqual(colon.match(/^#+ .+/gm));
    if (colon.includes('::more')) expect(reading).toContain('border of blue cloth draws the eye towards the light.');
    if (colon.includes('::group')) expect(reading).toContain('**Desk**');
  }
}, 30000);

it('changes only inherited properties when the catalog changes', () => {
  const entries = catalog as MarkdownPreset[];
  const updated = entries.map((preset) =>
    preset.name === 'grid promos'
      ? { ...preset, defaults: { ...preset.defaults, columns: '4', radius: 'small' } }
      : preset,
  );
  const resolve = (list: MarkdownPreset[], override: string) => {
    const text = ['::: grid promos', override, '## Guide', '### Audio', 'Recording', ':::'].join('\n');
    const block = parseBlocks(sectionLines(text, 'grid.md', 0, []), presetCatalog(list))[0]!;
    if (block.kind !== 'block') throw Error('expected grid');
    return { ...block.defaults, ...block.overrides };
  };
  expect(resolve(entries, '')).toMatchObject({ columns: '2', radius: 'large' });
  expect(resolve(updated, '::layout columns=3')).toMatchObject({
    columns: '3',
    radius: 'small',
    align: 'center',
  });
  expect(resolve(updated, '')).toMatchObject({ columns: '4', radius: 'small' });
  expect(() => presetCatalog([...entries, entries[0]!])).toThrow(/Duplicate/);
});

it.each([
  ['hero split\n## One', 'split needs'],
  ['gallery lineup\n## One\n### A\n::group name=Home\nA\n### B\nB', 'two groups'],
  ['gallery lineup\n## One\n### A\n::group name=All\nA\n### B\nB', 'other than All'],
  ['gallery features\n## One\n### A\nB\n::more\n### B\nC', 'extra card content'],
  ['gallery features\n## One\n### A\nB\n### B\nC', 'more directive'],
  ['selector pairs\n## One\n### A\nB\n### B\nC', 'one labelled'],
  ['section faq\n## One\n### A\nB\n::more\nOther\n### B\nC', 'extra card content'],
  ['gallery cinema\n::behavior wrap=auto\n## One', 'not supported'],
  ['section\n::appearance look=lineup\n## One', 'rail layout'],
  ['section\n::layout side=start\n## One', 'Media side'],
])('rejects incompatible settings and missing content in %s', async (body, reason) => {
  await expect(compile('::: ' + body + '\n:::')).rejects.toThrow(reason);
});

it('keeps group and more markers literal in fenced display code', async () => {
  const literal = '```md\n::group name=Home\n::more\n<More />\n@more\n```';
  expect(await compile('::: section\n' + literal + '\n:::')).toContain(literal);
});
