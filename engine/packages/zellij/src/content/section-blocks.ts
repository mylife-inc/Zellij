import markdownPresets from './markdown-presets.json';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import type { SourceLine } from './section-source';

export type Preset = 'section' | 'hero' | 'grid' | 'benchmark' | 'selector' | 'compare' | 'gallery' | 'image' | 'story';
export type Form = 'colon' | 'at' | 'tag';
export type Settings = Record<string, string>;
export interface Block {
  kind: 'block';
  preset: Preset;
  variant?: string;
  form: Form;
  line: SourceLine;
  defaults: Settings;
  overrides: Settings;
  children: Item[];
}
export type Cue = { kind: 'cue'; name: string; line: SourceLine; options: Settings };
export type Item = Block | Cue | { kind: 'text' | 'actions'; line: SourceLine; text: string } |
  { kind: 'heading'; line: SourceLine; depth: number; title: Settings } |
  { kind: 'cell' | 'row'; line: SourceLine; span: number };

// The same versioned catalog is embedded in the Rust CLI for offline discovery.

export type MarkdownPreset = { name: string; description: string; defaults: Settings; opening?: string };
export function presetCatalog(entries: readonly MarkdownPreset[]) {
  const catalog = new Map<string, Settings>();
  for (const { name, defaults } of entries) {
    if (catalog.has(name)) throw new Error('Duplicate Markdown preset ' + name);
    catalog.set(name, defaults);
  }
  return catalog;
}
const catalog = presetCatalog(markdownPresets as MarkdownPreset[]);

const allowed: Record<string, readonly string[]> = {
  side: ['start', 'end'],
  look: ['plain','billboard','ribbon','notes','promos','metrics','directory','specs','shortcuts','lineup','features','cinema','editorial'],
  controls: ['tabs', 'swatches', 'picker', 'steps', 'accordion'], select: ['one'], wrap: ['none', 'auto'],
  details: ['inline', 'panel'], pin: ['none', 'auto'], playback: ['manual', 'scroll'], radius: ['small', 'large'],
  layout: ['stack', 'grid', 'split', 'rail', 'accordion'], columns: ['1', '2', '3', '4', '5', '6'],
  align: ['start', 'center', 'end'], background: ['none', 'glow'],
  surface: ['plain', 'soft', 'dark'], motion: ['none', 'auto'],
  color: ['solid', 'gradient'], reveal: ['none', 'scroll'],
};
allowed.span = allowed.columns!;

function validate(line: SourceLine, values: Settings, names: readonly string[]) {
  for (const [name, value] of Object.entries(values)) {
    if (!names.includes(name)) line.fail('Unexpected section setting "' + name + '".');
    if (name === 'position') {
      if (!/^(?:100|[0-9]{1,2})%$/.test(value)) line.fail('Expected position between 0% and 100%.');
      continue;
    }
    if (!allowed[name]!.includes(value)) line.fail('Expected ' + name + ' to be one of ' + allowed[name]!.join(', ') + '.');
  }
  return values;
}

// Only literal options can become presentation settings. Never copy raw
// attribute text, expressions or arbitrary property names into the output.
function options(line: SourceLine, raw: string, positional?: string) {
  const values: Settings = Object.create(null);
  let rest = raw.trim();
  if (positional && /^[\w-]+(?:\s|$)/.test(rest)) {
    const word = rest.split(/\s/, 1)[0]!;
    values[positional] = word;
    rest = rest.slice(word.length).trimStart();
  }
  while (rest) {
    const part = /^([a-z]+)=(?:"([#\w./%, -]+)"|'([#\w./%, -]+)'|([#\w./%-]+))(?=\s|$)/.exec(rest);
    if (!part) return line.fail('Use literal name=value settings.');
    const name = part[1]!;
    if (Object.hasOwn(values, name)) line.fail('Duplicate setting "' + name + '".');
    values[name] = (part[2] ?? part[3] ?? part[4])!;
    rest = rest.slice(part[0].length).trimStart();
  }
  return values;
}

function openBlock(line: SourceLine, presets: ReadonlyMap<string, Settings>): Block | undefined {
  const match = /^(::: +|@)(section|hero|grid|benchmark|selector|compare|gallery|image|story)(?:\s+(.*))?$/.exec(line.text) ??
    /^(<)(Section|Hero|Grid|Benchmark|Selector|Compare|Gallery|Image|Story)(?:\s+([^>]*))?>\s*$/.exec(line.text);
  if (!match || line.text.trimEnd().endsWith('/>')) return;
  const form = match[1] === '<' ? 'tag' : match[1] === '@' ? 'at' : 'colon';
  const preset = match[2]!.toLowerCase() as Preset;
  const baseSettings = presets.get(preset);
  const raw = match[3] ?? '';
  // An ordinary mention at the beginning of a paragraph is still prose.
  if (form === 'at' && raw && !raw.includes('=') && !presets.has(preset + ' ' + raw.trim())) return;
  const values = options(line, raw, form === 'tag' ? undefined : 'variant');
  const { variant, ...overrides } = values;
  const variantSettings = variant ? presets.get(preset + ' ' + variant) : undefined;
  if (variant && !variantSettings) line.fail('Unknown ' + preset + ' variant "' + variant + '".');
  if (!variant && !baseSettings) {
    const names = [...presets.keys()].filter(name => name.startsWith(preset + ' ')).map(name => name.split(' ')[1]);
    line.fail('Choose a ' + preset + ' variant from ' + names.join(', ') + '.');
  }
  const { unit, ...base } = overrides;
  if (preset === 'benchmark') {
    if (!unit || !/^[a-zA-Z][a-zA-Z0-9-]{0,19}$/.test(unit)) line.fail('Give the benchmark a unit such as unit=fps.');
  } else if (unit) line.fail('Only a benchmark accepts a unit.');
  validate(line, base, ['columns', 'align', 'background', 'surface', 'motion']);
  const defaults = { layout: 'stack', ...baseSettings, ...variantSettings };
  return { kind: 'block', form, preset, variant, line, defaults, overrides, children: [] };
}

const directiveNames: Record<string, string[]> = {
  layout: ['layout', 'columns', 'align', 'side'], appearance: ['background', 'surface', 'radius', 'look'],
  behavior: ['motion', 'select', 'controls', 'wrap', 'details', 'position', 'pin', 'playback'],
  title: ['color', 'reveal'], cell: ['span'], row: ['span'],
};

const cueNames = new Set(['swatch', 'point', 'layer', 'film', 'clip', 'views', 'data', 'choices', 'bars', 'facts', 'group', 'more']);

function directive(text: string, form: Form) {
  if (form === 'tag') {
    const match = /^<(Layout|Appearance|Behavior|Title|Cell|Row|Swatch|Point|Layer|Film|Clip|Views|Data|Choices|Bars|Facts|Group|More)(?:\s+([^>]*?))?\s*\/>\s*$/.exec(text);
    if (match) return { name: match[1]!.toLowerCase(), raw: match[2] ?? '' };
    const actions = /^<Actions>(.+)<\/Actions>\s*$/.exec(text);
    if (actions) return { name: 'actions', raw: actions[1]! };
  } else {
    const match = /^(::|@)([a-z]+)(?:\s+(.*))?$/.exec(text);
    if (match && match[1] === '@' && match[2] !== 'actions' && !cueNames.has(match[2]!) && !Object.hasOwn(directiveNames, match[2]!)) return;
    if (match && match[1] === (form === 'at' ? '@' : '::')) return { name: match[2]!, raw: match[3] ?? '' };
  }
}

const actionParser = unified().use(remarkParse);

export function parseBlocks(lines: SourceLine[], presets: ReadonlyMap<string, Settings> = catalog): Item[] {
  let index = 0;
  let count = 0;
  function parse(block?: Block, depth = 0): Item[] {
    const children: Item[] = [];
    let pending: { line: SourceLine; title: Settings } | undefined;
    let started = false;
    while (index < lines.length) {
      const line = lines[index++]!;
      const text = line.text;
      const mark = line.literal ? '' : text.trimEnd();
      if (pending && text.trim() && !line.heading) pending.line.fail('A title setting must precede a Markdown heading.');
      if (block && /^(:::|@end|<\/(?:Section|Hero|Grid|Benchmark|Selector|Compare|Gallery|Image|Story)>)$/.test(mark)) {
        const tag = block.preset[0]!.toUpperCase() + block.preset.slice(1);
        const expected = block.form === 'tag' ? '</' + tag + '>' : block.form === 'at' ? '@end' : ':::';
        if (mark !== expected) line.fail('Expected ' + expected + ' to close ' + block.preset + '.');
        return children;
      }
      const nested = mark ? openBlock(line, presets) : undefined;
      if (nested) {
        if (block && block.form !== nested.form) line.fail('Use one section syntax within a nested block.');
        if (depth >= 8 || ++count > 128) line.fail('Limit sections to 8 levels and 128 blocks per document.');
        nested.children = parse(nested, depth + 1);
        children.push(nested);
        started = true;
        continue;
      }
      const setting = block && mark ? directive(mark, block.form) : undefined;
      if (block && !setting && /^(?:(?:::|@)(?:actions|title|layout|appearance|behavior|cell|row|swatch|point|layer|film|clip|views|data|choices|bars|facts|group|more)\b|<(?:Actions|Title|Layout|Appearance|Behavior|Cell|Row|Swatch|Point|Layer|Film|Clip|Views|Data|Choices|Bars|Facts|Group|More)\b)/.test(mark)) {
        line.fail('Use matching directives in one section syntax.');
      }
      if (block && setting) {
        const { name, raw } = setting;
        if (name === 'actions') {
          const parts = actionParser.parse(raw).children;
          const p = parts[0];
          if (parts.length !== 1 || p?.type !== 'paragraph' ||
            p.children.some(child => child.type !== 'link' && !(child.type === 'text' && !child.value.trim()))) {
            line.fail('Provide action links separated by spaces.');
          }
          children.push({ kind: 'actions', line, text: raw });
          started = true;
          continue;
        }
        if (cueNames.has(name)) {
          const fields = options(line, raw);
          if (name === 'views') {
            if (started || block.overrides.areas || !fields.areas || Object.keys(fields).length !== 1) {
              line.fail('Set views once above the body with areas="1 2 / 1 3".');
            }
            block.overrides.areas = fields.areas!;
          } else {
            children.push({ kind: 'cue', name, line, options: fields });
            // A story's film declaration belongs to its settings before the heading.
            if (name !== 'film' || !['film', 'portal'].includes(block.variant!)) started = true;
          }
          continue;
        }
        if (!Object.hasOwn(directiveNames, name)) line.fail('Unknown section directive "' + name + '".');
        const opts = options(line, raw, name === 'layout' ? 'layout' : undefined);
        if (name === 'layout' && opts.kind) {
          if (opts.layout) line.fail('Duplicate layout kind.');
          opts.layout = opts.kind;
          delete opts.kind;
        }
        validate(line, opts, directiveNames[name]!);
        if (!Object.keys(opts).length && name !== 'cell' && name !== 'row') {
          line.fail('Provide at least one ' + name + ' setting.');
        }
        if (name === 'title') {
          pending = { line, title: opts };
        } else if (name === 'cell' || name === 'row') {
          children.push({ kind: name, line, span: Number(opts.span ?? 1) });
          started = true;
        } else {
          if (started) line.fail('Place ' + name + ' above the section body.');
          for (const [key, value] of Object.entries(opts)) {
            if (Object.hasOwn(block.overrides, key)) line.fail('Duplicate setting "' + key + '".');
            block.overrides[key] = value;
          }
        }
        continue;
      }
      if (mark && line.heading && block) {
        children.push({ kind: 'heading', depth: line.heading, line, title: pending?.title ?? {} });
        pending = undefined;
      } else {
        children.push({ kind: 'text', line, text });
      }
      if (text.trim()) started = true;
    }
    if (block) block.line.fail('Missing closing delimiter for ' + block.preset + '.');
    return children;
  }
  return parse();
}
