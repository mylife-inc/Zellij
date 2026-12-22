import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { compileSectionSource } from './section-authoring';
import { readHeadings } from '../mdx/headings';

const page = readFileSync('../../../docs/zellij-docs/content/03-sections/immersive.mdx', 'utf8');
const fixture = readFileSync('../../../docs/tests/page-studies/immersive.md', 'utf8');
const compile = (content: string) => compileSectionSource(content, 'tour.md');

it('keeps the five scrolling recipes equivalent to the complete page in every spelling', async () => {
  const blocks = [...page.matchAll(/^```mdx?\n([\s\S]*?)\n```/gm)].map((m) => m[1]!);
  expect(blocks).toHaveLength(16);
  for (let i = 0; i < 15; i += 3) {
    const source = blocks[i]!;
    expect(fixture).toContain(source);
    const rich = await compile(source);
    expect(await compile(blocks[i + 1]!)).toBe(rich);
    expect(await compile(blocks[i + 2]!)).toBe(rich);
    const linear = await compileSectionSource(source, 'tour.md', source, 'reading');
    expect(linear.match(/^#+ .+/gm)).toEqual(source.match(/^#+ .+/gm));
    expect(linear.match(/^!\[/gm)?.length).toEqual(source.match(/^!\[/gm)?.length);
    expect(linear).not.toMatch(/^::|<SectionStory|<SectionFilm/m);
    expect(readHeadings(rich).length).toBe(source.match(/^#+ .+/gm)?.length);
  }
  expect(fixture).toContain(blocks[15]);
}, 30000);

it('allows a photo-only portal, a linear reveal and a light sequence', async () => {
  const portal = await compile('::: story portal\n## Vista\n![Ridge :: ridge.png]\n:::');
  expect(portal).toContain('mode="portal"');
  expect(portal).not.toContain('SectionFilm');
  const styled = await compile(
    fixture
      .slice(fixture.indexOf('::: story reveal'))
      .replace('::: story reveal', '::: story reveal\n::behavior pin=none')
      .replace('::: story sequence', '::: story sequence\n::appearance surface=plain'),
  );
  expect(styled).toMatch(/motion="none" mode="reveal"/);
  expect(styled).toMatch(
    /data-surface="plain"[^>]*>\n<div className="zs-stage-lead">\n## Check a print proof/,
  );
});

it.each([
  ['story reveal\n## Cover\n![A :: a.jpg]', 'subheading'],
  ['story portal\n## Vista', 'opening picture'],
  ['story portal\n## Vista\n![A :: a.jpg]\n### Extra', 'single title'],
  ['story portal\n::film src=assets/a.mp4 captions=assets/a.vtt\n## Vista\n![A :: a.jpg]', 'transcript'],
  [
    'story portal\n::film src=assets/../a.mp4 captions=assets/a.vtt\n## Vista\n![A :: a.jpg]\n[Text :: #vista]',
    'local assets',
  ],
  ['story exploded\n## Parts\n![A :: a.png]', 'between 2 and 12'],
  ['story sequence\n## Optics\n### A\n![A :: a.jpg]\n### B', 'one labelled picture'],
  ['gallery editorial\n## Tour\n### A\n![A :: a.jpg]\nA.\n### B\nB.', 'one labelled picture'],
  ['hero surface=dark\n## Cover', 'Dark surfaces'],
])('rejects invalid stage input %s', async (source, message) => {
  await expect(compile('::: ' + source + '\n:::')).rejects.toThrow(message);
});
