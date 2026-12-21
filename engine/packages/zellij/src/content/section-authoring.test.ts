import { comparisonData, chooseMeasurement } from '../sections/components/comparison-data';
import { renderToStaticMarkup } from 'react-dom/server';
import { compileMDX } from 'next-mdx-remote/rsc';
import { expect, it } from 'vitest';

import { compileSectionSource } from './section-authoring';
import { mdxComponents } from '../mdx/components';
import { readHeadings } from '../mdx/headings';
import { mdxOptions } from '../mdx/pipeline';
import { mdxToText } from '../search/build-index';

const compile = (text: string) => compileSectionSource(text, 'chapter.mdx');

async function render(source: string) {
  const { content } = await compileMDX({ source, components: mdxComponents(), options: await mdxOptions() });
  return renderToStaticMarkup(content);
}

const forms = [
  ['::: hero glow', '::title reveal=none', '## Sound', '', '::actions [Explore :: #sound]', ':::'],
  ['@hero glow', '@title reveal=none', '## Sound', '', '@actions [Explore](#sound)', '@end'],
  ['<Hero variant="glow">', '<Title reveal="none" />', '## Sound', '', '<Actions>[Explore :: #sound]</Actions>', '</Hero>'],
];

it('lowers all forms identically and overrides only the requested title property', async () => {
  const outputs = await Promise.all(forms.map(lines => compile(lines.join('\n'))));
  expect(new Set(outputs).size).toBe(1);
  const source = outputs[0]!;
  const html = await render(source);
  expect(html).toContain('data-color="gradient" data-reveal="none"');
  expect(html).toContain('data-background="glow"');
  expect(html).toContain('<h2 id="sound"');
  expect(html).toContain('href="#sound">Explore</a>');
  expect(mdxToText(source)).toBe('Sound Explore');
  expect(await compile('::: hero glow\n## Sound\n:::')).toContain('data-reveal="scroll"');
  expect(await compile('::: hero\n## Sound\n:::')).toContain('data-color="solid"');
}, 30_000);

it('preserves nested sections and repeated heading fragments in automatic grids', async () => {
  const source = await compile([
    '::: grid columns=2', '## Features', '### Audio', 'First.', '#### Detail', 'More.',
    '::: section', '::layout stack align=center', '::appearance surface=soft',
    '::behavior motion=none', '### Nested', ':::',
    '### Audio', 'Second.', ':::',
  ].join('\n'));
  const html = await render(source);
  expect(html.match(/class="zs-cell"/g)).toHaveLength(2);
  expect(html).toContain('data-align="center"');
  expect(html).toContain('data-motion="none"');
  expect(readHeadings(source).map(h => h.id)).toEqual(['features', 'audio', 'detail', 'nested', 'audio-1']);
  expect(html).toContain('id="audio-1"');
});

it('uses explicit cells for spans and forced rows, ignoring headings as boundaries', async () => {
  const variants = [
    ['::: grid bento columns=3', '::cell span=2', '::row', ':::'],
    ['@grid bento columns=3', '@cell span=2', '@row', '@end'],
    ['<Grid variant="bento" columns="3">', '<Cell span="2" />', '<Row />', '</Grid>'],
  ];
  const outputs = await Promise.all(variants.map(([start, cell, row, end]) =>
    compile([start, '## Two', cell, '### One', '### Still one', row, 'Body', end].join('\n'))));
  expect(new Set(outputs).size).toBe(1);
  const html = await render(outputs[0]!);
  expect(html.match(/class="zs-cell"/g)).toHaveLength(2);
  expect(html).toContain('data-span="2"');
  expect(html).toContain('data-row="true"');
  expect(html).toContain('data-surface="soft"');
});

it('keeps code, escaped marks, expressions, attributes, references and ordinary Markdown untouched', async () => {
  const text = [
    '~~~md', '::: hero glow', '## Example', '::actions [Read :: #here]', ':::', '~~~',
    '', '`[inline :: #here]`', '', '\\[escaped :: target]', '', '\\::: hero', '',
    '[label :: original](#here)', '![label :: alt](img.png)', '',
    '[ref :: key][a]', '', '[a]: #here', '', '<Card title="[literal :: #title]" />', '',
    '{"[literal :: #value]"}', '', '@hero wrote this paragraph.',
  ].join('\n');
  expect(await compile(text)).toBe(text);
});

it('uses normal link and asset paths and handles shorthand in prose and tables', async () => {
  const source = await compile([
    '[Site :: https://example.org/guide?q=a&b=c] and [Here :: #heading]',
    '', '![Diagram :: assets/diagram.svg]', '', '| Guide |', '| --- |', '| [Open :: /guide] |',
  ].join('\n'));
  expect(source).toContain('[Site](https://example.org/guide?q=a&b=c) and [Here](#heading)');
  expect(source).toContain('![Diagram](/_zellij/assets/diagram.svg)');
  expect(source).toContain('| [Open](/guide) |');
});

it('respects explicitly imported components and ordinary mentions inside prose', async () => {
  const local = 'import Hero from "./hero"\n\n<Hero variant="custom">\n## Render me\n</Hero>';
  expect(await compile(local)).toBe(local);
  expect(await compile('@section\n@reader left a note\n@end')).toContain('@reader left a note');
});

it('parses layout options consistently across Markdown and MDX', async () => {
  const a = await compile('::: section\n::layout stack align=center\n::appearance background=glow\n## Heading\n:::');
  const b = await compile('<Section>\n<Layout kind="stack" align="center" />\n<Appearance background="glow" />\n## Heading\n</Section>');
  expect(a).toBe(b);
});

it.each([
  ['::: hero\n::actions no link\n:::', 'action links'],
  ['::: hero\n@title color=gradient\n## Text\n:::', 'matching directives'],
  ['::: hero\n::title\n## Heading\n:::', 'at least one title'],
  ['::: hero glow\n## Wrong', 'Missing closing'],
  ['::: hero\n@end', 'Expected :::'],
  ['::: section\n@hero glow\n@end\n:::', 'one section syntax'],
  ['::: hero wrong\n:::', 'Unknown hero variant'],
  ['::: hero\n## Body\n::behavior motion=none\n:::', 'above the section body'],
  ['::: hero\n::title reveal=none\nText\n:::', 'precede a Markdown heading'],
  ['::: hero\n::title reveal=none reveal=scroll\n## X\n:::', 'Duplicate'],
  ['::: grid columns=2\n::cell span=3\nText\n:::', 'span exceeds'],
  ['::: grid columns=2\n## Heading\n:::', 'needs item headings'],
  ['::: grid columns=2\n::cell\n::row\nAnother\n:::', 'Empty grid cell'],
  ['::: section\n::row\nOops\n:::', 'require a grid'],
  ['<Hero variant={getVariant()}>\n## Title\n</Hero>', 'literal'],
  ['::: section\n::appearance class=oops\n:::', 'Unexpected'],
  ['[Oops :: javascript:alert(1)]', 'Unsupported'],
  ['[Oops :: javascript&#58;alert(1)]', 'Unsupported'],
  ['::: section\n'.repeat(9) + ':::\n'.repeat(9), 'Limit sections'],
])('reports invalid source %j', async (text, message) => {
  await expect(compile(text)).rejects.toThrow(message);
});

const benchmark = `::: benchmark unit=fps
## Rendering speed

| Size | Scene | Studio | Air | Mini |
| --- | --- | --- | --- | --- |
| 13″ | City | 108 | 72 | 54 |
| 13″ | Forest | 83 | 62 | 44 |
| 15″ | City | 120 | 90 | 68 |
| 15″ | Forest | 102 | 79 | 58 |
:::`;

it('keeps the exact source measurements in a readable, searchable table in all forms', async () => {
  const sources = [
    benchmark,
    benchmark.replace('::: benchmark', '@benchmark').replace(':::', '@end'),
    benchmark.replace('::: benchmark unit=fps', '<Benchmark unit="fps">').replace(':::', '</Benchmark>'),
  ];
  const lowered = await Promise.all(sources.map(compile));
  expect(new Set(lowered).size).toBe(1);
  const html = await render(lowered[0]!);
  expect(html).toContain('All measurements in fps');
  expect(html.match(/<tr>/g)).toHaveLength(5);
  expect(html).toContain('<td>102</td>');
  expect(html).toContain('data-collapsed="false"');
  expect(mdxToText(lowered[0]!)).toContain('Forest 102 79 58');
  expect(await compile(benchmark.replace('## Rendering', '::title color=gradient\n## Rendering')))
    .toContain('data-color="gradient"');
}, 30_000);

it('keeps valid choices and resets an unavailable pair in source order with a stable scale', () => {
  const data = comparisonData([
    ['Format', 'Place', 'Time'],
    ['A', 'City', '0'], ['A', 'Forest', '14.70'], ['B', 'City', '12'],
  ], (_, reason) => { throw new Error(reason); });
  expect(chooseMeasurement(data, 'A', 'Forest').current.values).toEqual(['14.70']);
  expect(chooseMeasurement(data, 'B', 'Forest').current.second).toBe('City');
  expect(chooseMeasurement(data, 'A', 'City').current.values).toEqual(['0']);
  expect(data.maximum).toBe(14.7);
});

it.each([
  ['unit=fps', '', 'unit=fps'],
  ['Studio | Air', 'Air | Air', 'unique'],
  ['15″ | Forest', '15″ | City', 'Duplicate combination'],
  ['108', '-5', 'nonnegative'],
  ['108', '', 'nonnegative'],
  ['108', '1 | 2', 'one value'],
  ['108', 'NaN', 'nonnegative'],
  ['108', '[label](#x)', 'plain text'],
  ['108', '{100+8}', 'plain text'],
])('rejects invalid benchmark input %j changing to %j', async (value, replacement, reason) => {
  await expect(compile(benchmark.replace(value, replacement))).rejects.toThrow(reason);
});
