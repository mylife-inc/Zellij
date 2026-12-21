import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import type { Block, Cue, Item, Settings } from './section-blocks';
import type { SourceLine } from './section-source';
import { assetUrl } from './paths';

export type RenderItem = (item: Item) => string;
type Heading = Extract<Item, { kind: 'heading' }>;
export interface Panel {
  heading: Heading;
  label: string;
  items: Item[];
}

export const markdown = unified().use(remarkParse).use(remarkGfm);
export const nonempty = (item: Item) => item.kind !== 'text' || Boolean(item.text.trim());

/** Keep author text in Markdown. Only an encoded plain copy becomes the
 * accessible control label, so quotes cannot create additional attributes. */
export function labelOf(heading: Heading) {
  const parsed = markdown.parse(heading.line.text).children[0];
  if (parsed?.type !== 'heading') return heading.line.fail('Expected a Markdown heading.');
  const collect = (node: typeof parsed | (typeof parsed.children)[number]): string =>
    'value' in node ? node.value : 'children' in node ? node.children.map(collect).join('') : '';
  const label = collect(parsed).trim();
  if (!label) return heading.line.fail('Use a non-empty text label for each choice.');
  return label;
}

export function splitPanels(block: Block) {
  const items = block.children.filter(nonempty);
  const title = items.find((item): item is Heading => item.kind === 'heading');
  if (!title) return block.line.fail('A section title is required.');
  const intro: Item[] = [];
  const panels: Panel[] = [];
  const used = new Set<string>();
  for (const item of block.children) {
    if (item.kind === 'heading' && item !== title) {
      if (item.depth <= title.depth) item.line.fail('Choice headings must be below the section title.');
      if (item.depth === title.depth + 1) {
        const label = labelOf(item);
        if (used.has(label)) item.line.fail('Duplicate choice label "' + label + '".');
        used.add(label);
        panels.push({ heading: item, label, items: [] });
        continue;
      }
    }
    (panels.at(-1)?.items ?? intro).push(item);
  }
  return { title, intro, panels, label: encodeURIComponent(labelOf(title)) };
}

export function requireItems(block: Block, count: number, max = 24) {
  if (count < 2 || count > max) block.line.fail('Provide between 2 and ' + max + ' choices.');
}

export function takeCue(items: Item[], name: string, required: string[]): Cue | undefined {
  const cues = items.filter((item): item is Cue => item.kind === 'cue' && item.name === name);
  if (cues.length > 1) cues[1]!.line.fail('Duplicate ' + name + ' directive.');
  const cue = cues[0];
  if (cue) {
    if (required.some(key => !cue.options[key]) || Object.keys(cue.options).length !== required.length) {
      cue.line.fail('Expected ' + name + ' with ' + required.join(' and ') + '.');
    }
    items.splice(items.indexOf(cue), 1);
  }
  return cue;
}

export interface Picture {
  source: string;
  alt: string;
  url: string;
  line: SourceLine;
}

/** Extract only standalone images, preserving inline imagery and code. */
export function takePictures(items: Item[]): Picture[] {
  const images: Picture[] = [];
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i]!;
    if (item.kind !== 'text' || item.line.literal || !item.text.startsWith('![')) continue;
    const p = markdown.parse(item.text).children[0];
    if (p?.type !== 'paragraph' || p.children.length !== 1 || p.children[0]?.type !== 'image') continue;
    const { url, alt } = p.children[0];
    if (!alt?.trim() || !url || /^(?!https?:\/\/)[^/?#]*:/i.test(url)) return item.line.fail('Provide a labelled image with a valid source.');
    images.unshift({ source: item.text, alt, url, line: item.line });
    items.splice(i, 1);
  }
  return images;
}

export function validateInteraction(block: Block, settings: Settings) {
  if (settings.surface === 'dark' && !(block.preset === 'story' && ['sequence', 'exploded', 'portal', 'reveal'].includes(block.variant!))) {
    block.line.fail('Dark surfaces require a reveal, portal, sequence or exploded story.');
  }
  const modes: Record<string, boolean> = {
    controls: settings.select === 'one', select: ['section', 'selector'].includes(block.preset),
    areas: settings.select === 'one', position: block.variant === 'wipe', wrap: block.preset === 'gallery' && settings.layout !== 'rail',
    details: block.variant === 'hotspots' || settings.layout === 'rail', pin: block.preset === 'story' && block.variant !== 'film', playback: block.variant === 'film',
  };
  for (const [key, supported] of Object.entries(modes)) {
    if (!supported && block.overrides[key]) block.line.fail('Setting "' + key + '" is not supported by this section.');
  }
  if (settings.select && !['stack','accordion'].includes(settings.layout!)) block.line.fail('Use a stack layout for choices. Nest a grid within a choice.');
}

export function localFilm(cue: Cue) {
  const { src, captions } = cue.options;
  if (![src, captions].every(path => path && /^assets\/[\w./-]+$/.test(path) && !path.split('/').includes('..')) ||
      !/\.(mp4|webm)$/i.test(src!) || !/\.vtt$/i.test(captions!)) {
    cue.line.fail('Use local assets/ paths for an MP4 or WebM film and VTT captions.');
  }
  return 'src="' + assetUrl(src!) + '" captions="' + assetUrl(captions!) + '"';
}
