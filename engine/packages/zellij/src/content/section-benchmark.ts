import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import { comparisonData } from '../sections/components/comparison-data';
import type { Block, Cue, Item } from './section-blocks';

const parser = unified().use(remarkParse).use(remarkGfm);

/** Validate the original cells, including extras that GFM would silently
 * truncate. Retain the table as Markdown for heading search and print. */
export function benchmarkSource(block: Block, render: (item: Item) => string): string[] {
  const items = block.children.filter(item => item.kind !== 'text' || item.text.trim());
  const [heading, ...content] = items;
  const generic = block.preset === 'section';
  const source = generic ? content.shift() : undefined;
  const start = generic ? content.findIndex(item => item.kind === 'cue') : -1;
  const views = start === -1 ? [] : content.splice(start);
  const rows = content;
  if (heading?.kind !== 'heading' || !rows.length) return block.line.fail('A benchmark needs a heading followed by a table.');
  const tableSource = rows.map(item => {
    if (item.kind !== 'text' || !item.text.trim().startsWith('|')) return item.line.fail('Use a single pipe table after the benchmark heading.');
    return item.text;
  }).join('\n');
  const tree = parser.parse(tableSource);
  const table = tree.children[0];
  if (tree.children.length !== 1 || table?.type !== 'table') return rows[0]!.line.fail('Expected a Markdown table with a divider row.');
  const matrix = table.children.map(row => row.children.map(cell => {
    return cell.children.map(child => {
      if (child.type !== 'text' || /[{}<>]/.test(child.value)) {
        return rows[cell.position!.start.line - 1]!.line.fail('Use plain text in benchmark cells.');
      }
      return child.value;
    }).join('').trim();
  }));
  comparisonData(matrix, (index, reason) => rows[table.children[index]!.position!.start.line - 1]!.line.fail(reason));
  const settings = generic ? bindings(source, views, matrix[0]!, block) : { unit: block.overrides.unit!, views: 'bars' };
  return [render(heading), '<BenchmarkChart unit="' + settings.unit + '" views="' + settings.views + '">', '', tableSource, '', '</BenchmarkChart>'];
}

function checkOptions(cue: Cue, allowed: string[]) {
  if (Object.keys(cue.options).some(name => !allowed.includes(name))) cue.line.fail('Unexpected setting for ' + cue.name + '.');
}

// Resolve all references inside the current block. Only field indexes and
// presentation names reach the client, never expressions or selectors.
function bindings(source: Item | undefined, views: Item[], labels: string[], block: Block) {
  const [choices, ...outputs] = views;
  if (source?.kind !== 'cue' || source.name !== 'data' || choices?.kind !== 'cue' || choices.name !== 'choices' || !outputs.length) {
    return block.line.fail('Use data, a table, choices, then one or more bars or facts views.');
  }
  checkOptions(source, ['id']);
  checkOptions(choices, ['id', 'from', 'keys']);
  const id = source.options.id, selected = choices.options.id;
  if (!id || !selected || ![id, selected].every(s => /^[a-zA-Z][a-zA-Z0-9_-]*$/.test(s)) || id === selected) {
    return choices.line.fail('Data and choices need distinct local identifiers.');
  }
  if (choices.options.from !== id || choices.options.keys?.split(',').map(s => s.trim()).join(',') !== labels.slice(0, 2).join(',')) {
    choices.line.fail('Choose the first two columns from the named table.');
  }
  let unit: string | undefined;
  const descriptions = outputs.map(view => {
    if (view.kind !== 'cue' || !['bars', 'facts'].includes(view.name)) return view.line.fail('Expected bars or facts.');
    checkOptions(view, ['from', 'selected', 'fields', 'unit', ...(view.name === 'bars' ? ['scale'] : [])]);
    const opts = view.options;
    if (opts.from !== id || opts.selected !== selected) view.line.fail('Unknown local table or selection.');
    unit ??= opts.unit;
    if (!unit || !/^[a-zA-Z][a-zA-Z0-9-]{0,19}$/.test(unit) || opts.unit !== unit || (opts.scale && opts.scale !== 'shared')) {
      view.line.fail('Use one common unit and a shared scale.');
    }
    if (!opts.fields) return view.name;
    const indexes = opts.fields.split(',').map(name => labels.indexOf(name.trim()) - 2);
    if (indexes.some(index => index < 0) || new Set(indexes).size !== indexes.length) view.line.fail('Expected distinct measurement fields.');
    return view.name + ':' + indexes.join(',');
  });
  return { unit, views: descriptions.join('|') };
}
