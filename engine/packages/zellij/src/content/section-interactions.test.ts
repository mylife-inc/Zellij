import { readFileSync } from 'node:fs';
import { it, expect } from 'vitest';
import { compileMDX } from 'next-mdx-remote/rsc';
import { renderToStaticMarkup } from 'react-dom/server';
import { mdxComponents } from '../mdx/components';
import { mdxOptions } from '../mdx/pipeline';
import { compileSectionSource } from './section-authoring';
import { readHeadings } from '../mdx/headings';
import { viewAreas } from './view-areas';

const compile = (text: string) => compileSectionSource(text, 'views.md');
const source = [
  '::: selector finishes', '::views areas="2 1 / 3 1"', '## Finish',
  ...['Peach', 'Ink', 'White', 'Blue'].flatMap((name, index) => [
    '### ' + name, '::swatch color=#' + ['af935a', '101010', 'f0f0f0', '5577bb'][index],
    ...['Top', 'Side', 'Cable'].map(view => '![' + view + ' :: assets/' + name + view + '.svg]'),
    '', 'A **' + name + '** example.', '::actions [View :: #finish]',
  ]), ':::',
].join('\n');

async function render(raw: string) {
  const { content } = await compileMDX({ source: await compile(raw), components: mdxComponents(), options: await mdxOptions() });
  return renderToStaticMarkup(content);
}

it('keeps every view, action and fragment without JS, with complete syntax parity', async () => {
  const tags = source.replace('::: selector finishes', '<Selector variant="finishes">')
    .replace('::views areas="2 1 / 3 1"', '<Views areas="2 1 / 3 1" />')
    .replace(/::swatch color=(#\w+)/g, '<Swatch color="$1" />')
    .replace(/::actions (.+)/g, '<Actions>$1</Actions>').replace(':::', '</Selector>');
  const at = source.replace('::: selector','@selector').replace(':::\n','@end\n').replace(/:::$/, '@end').replaceAll('::views','@views').replaceAll('::swatch','@swatch').replaceAll('::actions','@actions');
  const a = await compile(source);
  expect(await compile(tags)).toEqual(a);
  expect(await compile(at)).toEqual(a);
  expect(readHeadings(a).map(h => h.id)).toEqual(['finish','peach','ink','white','blue']);
  const html = await render(source);
  expect(html.match(/<img /g)).toHaveLength(12);
  expect(html.match(/class="zs-views"/g)).toHaveLength(4);
  expect(html.match(/>View<\/a>/g)).toHaveLength(4);
  expect(html).toContain('/_zellij/assets/InkCable.svg');
  expect(html).not.toContain('hidden=""');
}, 30000);

it('supports linked content with nested layouts and no specialized preset', async () => {
  const html = await render('::: section\n::behavior select=one controls=tabs\n## Guide\n### A\n::: grid columns=2\n## Pair\n### Left\nBody\n### Right\nBody\n:::\n### B\nOther\n:::');
  expect(html.match(/zs-panel"/g)).toHaveLength(2);
  expect(html.match(/zs-cell"/g)).toHaveLength(2);
});

it('uses the same choice model for stops, ordinary images and baseline summaries', async () => {
  const stops = ['@selector stops', '@behavior controls=tabs', '## Focus', ...['Near', 'Close', 'Mid', 'Far'].flatMap(label =>
    ['### ' + label, '![' + label + '](/_zellij/assets/' + label + '.svg)', 'Caption ' + label]), '@end'].join('\n');
  expect((await render(stops)).match(/<img /g)).toHaveLength(4);
  const summary = await render('::: compare upgrade\n## Upgrade\n### One\n- 2 hours\n### Two\n- 1 hour\n:::');
  expect(summary).toContain('data-controls="picker"');
});

const models = ['::: compare models', '## Compare', ...['Size','Power'].flatMap(name =>
  ['### ' + name, '', '| Item | One | Two | Three |', '| --- | --- | --- | --- |', '| First | [See](#size) | 2 | 3 |','']), ':::'].join('\n');
it('keeps grouped labels, every model, links and measurements in static tables', async () => {
  const html = await render(models);
  expect(html.match(/<table>/g)).toHaveLength(2);
  expect(html.match(/scope="row"/g)).toHaveLength(2);
  expect(html.match(/>Three<\/th>/g)).toHaveLength(2);
  expect(html).toContain('href="#size">See</a>');
  await expect(compile(models.replace('One | Two', 'Two | One'))).rejects.toThrow('same order');
});

it('rejects non-rectangular areas, holes, and incorrect picture counts', () => {
  expect(viewAreas('2 1 / 3 1',3)?.gridTemplateAreas).toBe('"v2 v1" "v3 v1"');
  for (const areas of ['1 2 / 1 1', '1 2 / 3', '2 3 / 3 2', '1 2 / 4 3']) expect(viewAreas(areas, 3)).toBeUndefined();
});
it.each([
  [source.replace('![Side :: assets/InkSide.svg]',''), 'same 2'],
  [source.replace('#101010','#oops'), 'six-digit'],
  [source.replace('2 1 / 3 1', '1 2 / 2 3'), 'rectangular'],
  [source.replace('### Ink','### White'), 'Duplicate choice'],
  [source.replace('::swatch color=#101010',''), 'swatch'],
  ['::: selector stops\n## Focus\n### Far\nBody\n### Near\nBody\n:::', 'picture'],
  ['::: gallery turntable\n## Spin\n![A :: assets/a.svg]\n:::', 'between 2'],
  ['::: image hotspots\n## Parts\n![A :: assets/a.svg]\n### A\n::point x=110% y=5%\nBody\n### B\nBody\n:::', 'coordinates'],
  ['::: story layers\n## Parts\n### A\n::layer over=previous effect=fade\n![A :: assets/a.svg]\n### B\nBody\n:::', 'initial scene'],
  ['::: story film\n::film src=assets/a.mp4 captions=assets/a.vtt\n## Film\n[Text :: #film]\n### A\n::clip start=0 end=4\n![A :: assets/a.svg]\n### B\n::clip start=3 end=5\n![B :: assets/b.svg]\n:::', 'non-overlapping'],
  ['::: compare wipe\n## Test\n![Only :: assets/one.svg]\n:::', 'two labelled'],
  ['::: section\n::behavior pin=none\n## Test\n:::', 'not supported'],
])('validates panel input %s', async (text, error) => {
  await expect(compile(text)).rejects.toThrow(error);
});

it('compiles the actual interactive guide and its 34 copyable examples', async () => {
  const doc = readFileSync('../../../docs/zellij-docs/content/03-sections/interactive.mdx', 'utf8');
  const snippets = Array.from(doc.matchAll(/^```mdx?\n([\s\S]*?)\n```/gm), match => match[1]!);
  expect(snippets).toHaveLength(34);
  for (let i = 1; i < snippets.length; i += 3) {
    const [at, tag] = await Promise.all([compile(snippets[i + 1]!), compile(snippets[i + 2]!)]);
    expect(at).toEqual(tag);
  }
  const html = await render(snippets.join('\n\n'));
  expect(html.match(/class="zs-models"/g)).toHaveLength(3);
  expect(html.match(/class="zs-wipe"/g)).toHaveLength(3);
  expect(html.match(/class="zellij-compose-story"/g)).toHaveLength(6);
  expect(html.match(/class="zs-linked"/g)).toHaveLength(19);
  expect(html.match(/<track /g)).toHaveLength(9);
}, 30000);

it('binds bar and fact views to the same local selection and rejects missing references', async () => {
  const body = `::: section
::behavior select=one

## A chart and a fact

::data id=runs
| Size | Scene | Studio | Air | Mini |
| --- | --- | --- | --- | --- |
| 13″ | City | 108 | 72 | 54 |
| 13″ | Forest | 83 | 62 | 44 |
| 15″ | City | 120 | 90 | 68 |
| 15″ | Forest | 102 | 79 | 58 |

::choices from=runs keys="Size,Scene" id=run
::bars from=runs selected=run fields="Air,Mini" unit=fps scale=shared
::facts from=runs selected=run fields=Studio unit=fps
:::`;
  expect(await compile(body)).toContain('views="bars:1,2|facts:0"');
  await expect(compile(body.replace('selected=run', 'selected=external'))).rejects.toThrow('Unknown local');
  await expect(compile(body.replace('Size,Scene', 'Scene,Size'))).rejects.toThrow('first two columns');
  await expect(compile(body.replace('Air,Mini', 'Air,Air'))).rejects.toThrow('distinct measurement');
  await expect(compile(body.replace('fields=Studio', 'fields=Weight'))).rejects.toThrow('distinct measurement');
  await expect(compile(body.replace('fps','ms'))).rejects.toThrow('one common unit');
  expect((await compile(body + '\n\n' + body)).match(/views="bars:1,2\|facts:0"/g)).toHaveLength(2);
});
