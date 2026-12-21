import { readFile } from 'node:fs/promises';
import { expect, it } from 'vitest';
import { parse } from 'yaml';
import { compactMarkdown, compactYaml, titleField } from './compact-sections';
import { validateSection } from './model-schema';
import { registeredSectionTypes } from '../sections/registry';
import { FolderContentSource } from './folder-source';

const docs = '../../../docs/zellij-docs/content';
const md = (body: string, data = {}) => compactMarkdown('band.md', data, body, body)!;
const yaml = (source: string) => compactYaml('band.yaml', parse(source));
const validate = (raw: Record<string, unknown>) => validateSection('band', raw, message => {
  throw new Error(message);
});

it('checks alternate hero art and separated showcase copy on the home page', async () => {
  const home = (await new FolderContentSource({ contentDir: docs }).listPages()).find(page => page.name === 'home')!;
  expect(home.sections[0]).toMatchObject({
    type: 'hero', visualStyle: 'stage', visual: expect.any(String), visualDark: expect.any(String),
    alt: expect.stringMatching(/book/i),
  });
  expect(home.sections[1]).toMatchObject({ type: 'promo-grid', layout: 'showcase', items: [{ width: 'full' }] });
  expect(home.sections[2]).toMatchObject({ type: 'promo-grid', layout: 'showcase', items: [{ width: 'half' }, { width: 'half' }] });
});

it('round trips the entire catalog through both compact entry points without losing options', async () => {
  const kinds = registeredSectionTypes();
  expect(kinds.length).toBeGreaterThanOrEqual(25);
  for (const type of kinds) {
    const example = await readFile(docs + '/examples/' + type + '.yaml', 'utf8');
    const original = yaml(example);
    const { type: _type, [titleField(type)]: title, ...fields } = original;
    const compact = compactYaml('band.yaml', { [type]: title ?? null, ...fields });
    expect(validate(compact), type).toEqual(validate(original));
    const heading = title && type !== 'markdown-prose' ? '## ' + title : '';
    if (title && !heading) fields.heading = title;
    expect(validate(md('::: native ' + type + '\n' + heading + '\n:::', fields)), type).toEqual(validate(original));
  }
});

it('shows the same checked section for each pair of source tabs', async () => {
  const examples = await new FolderContentSource({ contentDir: docs }).listExamples();
  const pairs = examples.filter(example => example.markdown);
  expect(pairs.map(example => example.name).sort()).toEqual(
    [...registeredSectionTypes().filter(type => !['compose', 'media-accordion'].includes(type)), 'preset-location'].sort(),
  );
  const hero = pairs.find(x => x.name === 'hero-split')!.section;
  expect(hero).toMatchObject({
    titleGradient: ['accent', 'fg'], badgeIcon: 'folder-tree', media: 'right',
    cta: [{ style: 'primary' }, { style: 'ghost' }],
    highlights: [{ icon: 'file-text' }, { icon: 'palette' }, { icon: 'terminal' }],
    terminal: { title: 'terminal', body: expect.stringContaining('\n\n$ zel dev') },
  });
});

it('accepts Markdown cards, compact rows and individual full objects', () => {
  const original = validate(yaml(`type: feature-grid
heading: Tools
columns: 2
items:
  - {icon: pen, title: Write, body: 'A | B', href: /guide}
  - {title: Read}
  - {icon: play, title: Watch, href: /film}`));
  expect(validate(yaml(`feature-grid: Tools
columns: 2
items:
  - [pen, Write, 'A | B', /guide]
  - {title: Read}
  - [play, Watch, null, /film]`))).toEqual(original);
  expect(validate(md(`::: feature-grid columns=2
## Tools
### :pen: [Write :: /guide]
A | B
### Read
### :play: [Watch](/film)
:::`))).toEqual(original);
});

it('keeps punctuation, empty lines, directives and headings inside terminals verbatim', () => {
  const input = ['::: hero-split left', '# Build', '::actions [Guide](https://example.org)',
    '```terminal console', '### Output', '', '::test', '  $ zel build', '```', ':::'].join('\r\n');
  expect(validate(md(input))).toMatchObject({ media: 'left', headline: 'Build',
    terminal: { title: 'console', body: '### Output\n\n::test\n  $ zel build\n' } });
});

it('parses questions, stats, steps and explicit names without reinterpreting universal presets', () => {
  expect(validate(md('::: faq\n## Support\n### Where?\nHere.\n:::'))).toMatchObject({
    items: [{ question: 'Where?', answer: 'Here.' }],
  });
  expect(validate(md('::: stats-band\n- 2 | Birds\n- 3 | Dogs\n- 4 | Cats\n:::'))).toMatchObject({
    stats: [{ value: '2' }, { value: '3' }, { value: '4' }],
  });
  expect(validate(md('::: steps-panel\n- Start | Begin.\n- Finish | End.\n:::', {terminal: 'run'}))).toMatchObject({
    steps: [{ title: 'Start' }, { title: 'Finish' }],
  });
  expect(md('::: hero glow\n# Hi\n:::')).toBeUndefined();
  expect(md('::: gallery cinema\n# Hi\n:::')).toBeUndefined();
  expect(md('Text\n::: feature-grid\n:::')).toBeUndefined();
  const long = { type: 'hero', headline: 'Hello' };
  expect(compactYaml('original', long)).toBe(long);
});

it('pinpoints invalid shorthand and refuses conflicting fields', () => {
  expect(() => md('::: feature-grid\n## One\n## Two\n:::')).toThrow(/band.md:3.*Duplicate/);
  expect(() => md('::: hero-split\n::actions [One :: #one] prose\n:::')).toThrow(/band.md:2.*Expected/);
  expect(() => md('::: feature-grid\n- a | b | c | d | e\n:::')).toThrow(/band.md:2.*row/);
  expect(() => md('::: hero-split\n```terminal\nopen\n:::')).toThrow(/band.md:2.*Close/);
  expect(() => md('::: native unknown\n:::')).toThrow(/band.md:1.*Unknown/);
  expect(() => md('::: faq\n## A')).toThrow(/Close/);
  expect(() => yaml('hero: A\nheadline: B')).toThrow(/Duplicate/);
  expect(() => yaml('hero: A\nfaq: B')).toThrow(/one section/);
  expect(() => yaml('hero: A\nactions: "[Try :: /go]"\ncta: []')).toThrow(/Duplicate/);
  expect(() => validate(md('::: feature-grid columns=7\n- pin | Hello\n:::'))).toThrow(/columns/);
});

it('validates card-specific actions, options and typed lists', () => {
  const pricing = validate(yaml(`pricing-table: Editions
tiers:
  - name: Print
    price: $12
    features: Cover | Map
    cta: "[Read :: /sample]"`));
  expect(validate(md(`::: pricing-table
## Editions
### Print
::price $12
::features Cover | Map
::actions [Read :: /sample]
:::`))).toEqual(pricing);
  expect(() => md('::: bento-grid\n### Tool\n::options span=wide span=large\n:::')).toThrow(/Duplicate field/);
  expect(() => md('::: bento-grid\n### Tool\n::options unknown=x\n:::')).toThrow(/band.md:3/);
  expect(() => yaml('zigzag: A\nrows: [{title: A, cta: "[A :: /a] [B :: /b]"}]')).toThrow(/one card action/);
});
