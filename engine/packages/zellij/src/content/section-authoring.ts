import { checkLayout, collectionSource, splitSource } from './section-collection';
import { storySource } from './section-story';
import { comparisonSource } from './section-compare';
import { validateInteraction } from './section-panels';
import { linkedSource } from './section-linked';
import { benchmarkSource } from './section-benchmark';
import type { Block, Item } from './section-blocks';
import { parseBlocks } from './section-blocks';
import { sectionLines } from './section-source';
import { ZellijContentError } from '../errors';
import { syntaxLocation, textLocation, type LineLocation } from './source-origin';
import { loadMaths } from '../mdx/maths';

interface Cell {
  span: number;
  row: boolean;
  items: Item[];
}

function splitGrid(block: Block, columns: number) {
  const explicit = block.children.some(item => item.kind === 'cell' || item.kind === 'row');
  const intro: Item[] = [];
  const cells: Cell[] = [];
  let labelDepth: number | undefined;
  for (const item of block.children) {
    if (item.kind === 'cell' || item.kind === 'row') {
      if (!cells.length && item.kind === 'row') item.line.fail('Start the first grid item with cell.');
      if (item.span > columns) item.line.fail('Cell span exceeds the ' + columns + '-column grid.');
      cells.push({ span: item.span, row: item.kind === 'row', items: [] });
      continue;
    }
    if (!explicit && item.kind === 'heading') {
      labelDepth ??= item.depth;
      if (item.depth === labelDepth + 1) cells.push({ span: 1, row: false, items: [] });
    }
    (cells.at(-1)?.items ?? intro).push(item);
  }
  if (!cells.length) block.line.fail('A grid needs item headings one level below its title or explicit cells.');
  for (const cell of cells) {
    if (cell.items.every(i => i.kind === 'text' && !i.text.trim())) block.line.fail('Empty grid cell.');
  }
  return { intro, cells };
}

// Lower the checked model to ordinary MDX *before* indexing, checking links
// or rendering. Generated attributes contain only enumerated, validated values.
// Markdown children remain source so heading IDs, GFM and highlighting work.
function renderBlock(block: Block): string {
  const settings = { ...block.defaults, ...block.overrides };
  const { layout, columns, align = 'start', background = 'none', surface = 'plain', motion = 'auto' } = settings;
  checkLayout(block, settings);
  validateInteraction(block, settings);
  if (layout !== 'grid' && columns && block.variant !== 'models') block.line.fail('Columns require a grid layout.');
  const open = '<section className="zs-section" data-preset="' + block.preset +
    '" data-look="' + (settings.look ?? 'plain') + '" data-side="' + (settings.side ?? 'end') +
    '" data-align="' + align + '" data-background="' + background + '" data-surface="' + surface +
    '" data-motion="' + motion + '" data-radius="' + (settings.radius ?? 'auto') + '">';
  let first = true;
  function render(item: Item): string {
    switch (item.kind) {
      case 'block': return renderBlock(item);
      case 'cue': return item.line.fail('Unexpected ' + item.name + ' directive in this section.');
      case 'actions': return '<div className="zs-actions">\n' + item.text + '\n</div>';
      case 'heading': {
        const main = first && block.preset === 'hero';
        first = false;
        if (!main && !Object.keys(item.title).length) return item.line.text;
        const color = item.title.color ?? (main ? settings.color : undefined) ?? 'solid';
        const reveal = item.title.reveal ?? (main ? settings.reveal : undefined) ?? 'none';
        return '<div className="zs-title" data-color="' + color + '" data-reveal="' + reveal +
          '">\n' + item.line.text + '\n</div>';
      }
      case 'text': return item.text;
      default: return item.line.fail('Cells and rows require a grid layout.');
    }
  }
  if (layout === 'rail' || layout === 'accordion') return [open, ...collectionSource(block, settings, render), '</section>'].join('\n');
  if (layout === 'split') return [open, ...splitSource(block, render), '</section>'].join('\n');
  if (block.preset === 'story' || (block.preset === 'compare' && !settings.select)) {
    if (layout !== 'stack') block.line.fail('This preset requires a stack layout.');
    const lower = block.preset === 'story' ? storySource : comparisonSource;
    return [open, ...lower(block, settings, render), '</section>'].join('\n');
  }
  if (block.preset === 'section' && block.children.some(item => item.kind === 'cue' && item.name === 'data')) {
    if (layout !== 'stack' || settings.controls || settings.areas) block.line.fail('Data choices require a stack with default controls.');
    return [open, ...benchmarkSource(block, render), '</section>'].join('\n');
  }
  if (settings.select || block.preset === 'gallery' || block.preset === 'image') {
    return [open, ...linkedSource(block, settings, render), '</section>'].join('\n');
  }
  if (block.preset === 'benchmark') {
    if (layout !== 'stack') block.line.fail('A benchmark requires a stack layout.');
    return [open, ...benchmarkSource(block, render), '</section>'].join('\n');
  }
  if (layout !== 'grid') return [open, ...block.children.map(render), '</section>'].join('\n');
  const width = Number(columns ?? 3);
  const { intro, cells } = splitGrid(block, width);
  const items = cells.map(cell => [
    '<div className="zs-cell" data-span="' + cell.span + '" data-row="' + cell.row + '">',
    ...cell.items.map(render), '</div>',
  ].join('\n'));
  return [open, ...intro.map(render), '<div className="zs-items" data-columns="' + width + '">',
    ...items, '</div>', '</section>'].join('\n');
}

// A book has no selected state. Keep all panels, pictures, comparison rows
// and action links in source order. The rich lowering has already checked
// that every film has a still and transcript and every chart has a table.
function readingOrder(item: Item): string {
  switch (item.kind) {
    case 'block': {
      const items = item.children.map(readingOrder);
      const view = item.children.find(child => child.kind === 'cue' && ['bars', 'facts'].includes(child.name));
      const unit = view?.kind === 'cue' ? view.options.unit : item.overrides.unit;
      if (unit) items.push('', 'Unit: ' + unit);
      return ['', ...items, ''].join('\n');
    }
    case 'cue':
      return item.name === 'group' ? '\n**' + item.options.name + '**\n' : '';
    case 'cell': case 'row': return '';
    case 'actions': return '\n' + item.text + '\n';
    case 'text': return item.text;
    case 'heading': return item.line.text;
  }
}

export async function compileSectionSource(source: string, file: string, raw = source, target: 'rich' | 'reading' = 'rich'): Promise<string> {
  return (await compileMapped(source, file, textLocation(file, raw, source), target)).body;
}

// Keep origin information separate from the generated markup. Matching entire
// parsed leaf lines also covers pictures moved to a different slot by a layout.
// Repeated lines consume separate source positions, in order of occurrence.
export async function compileMapped(source: string, file: string, locate: LineLocation, target: 'rich' | 'reading' = 'rich') {
  const opening = /^(?:(?:[:]{3} +|@)(?:hero|section|grid|benchmark|selector|compare|gallery|image|story)\b|<(?:Hero|Section|Grid|Benchmark|Selector|Compare|Gallery|Image|Story)\b)/m;
  if (!opening.test(source) && !/[ \t]::[ \t]/.test(source)) {
    return { body: source, locate };
  }
  const [maths] = await loadMaths();
  let lines: ReturnType<typeof sectionLines>;
  try {
    lines = sectionLines(source, file, 0, maths ?? [], locate);
  } catch (error) {
    const at = syntaxLocation(error, locate);
    if (!at) throw error;
    throw new ZellijContentError(at + ': ' + (error as Error).message, file);
  }
  const document = parseBlocks(lines);
  const rich = document.map(item => item.kind === 'block' ? renderBlock(item) : item.line.text).join('\n');
  const body = target === 'reading' ? document.map(readingOrder).join('\n') : rich;
  const actions = new Map<typeof lines[number], string>();
  function collect(item: Item) {
    if (item.kind === 'block') item.children.forEach(collect);
    else if (item.kind === 'actions') actions.set(item.line, item.text);
  }
  document.forEach(collect);
  const positions = new Map<string, { line: number; offset: number }[]>();
  for (let index = lines.length - 1; index >= 0; index--) {
    const line = lines[index]!;
    const text = actions.get(line) ?? line.text;
    if (!text.trim()) continue;
    const entries = positions.get(text) ?? [];
    entries.push({ line: index + 1, offset: line.text.indexOf(text) });
    positions.set(text, entries);
  }
  const origins = body.split('\n').map(text => positions.get(text)?.pop());
  const mapped: LineLocation = (line, column) => {
    const match = origins[line - 1];
    return match && locate(match.line, match.offset + column);
  };
  return { body, locate: mapped };
}
