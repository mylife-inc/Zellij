import type { LineLocation } from './source-origin';
import { z } from 'zod';
import { yamlLocation } from './yaml-location';
import { formatZodError } from '../errors';
import presets from './markdown-presets.json';

// YAML is an authoring surface for the same blocks. Retain Markdown bodies
// so every cue, table, nested preset and future addition works in both forms.
const line = z.string().trim().min(1).regex(/^[^\r\n]+$/, 'Expected one line.');
const names = new Set(presets.map(preset => preset.name));
const item = z.object({
  title: line,
  body: z.string().optional(),
  actions: line.optional(),
}).strict();
const block = item.extend({
  preset: line.refine(name => names.has(name), 'Unknown preset. Run zel presets to list the names.'),
  title: line.optional(),
  columns: z.number().int().min(1).max(6).optional(),
  unit: line.regex(/^[a-zA-Z][a-zA-Z0-9-]{0,19}$/).optional(),
  layout: line.optional(),
  appearance: line.optional(),
  behavior: line.optional(),
  items: z.array(z.union([item, z.tuple([line, z.string()])])).min(1).optional(),
}).strict().refine(b => b.title || b.body?.trim(), 'Provide a title or Markdown body.');
type Block = z.infer<typeof block>;

type Path = (string | number)[];
function markdown(b: Block, prefix: Path, origins: Array<{ keys: Path; row: number } | undefined>) {
  const lines: string[] = [];
  function emit(keys: Path, value: string) {
    value.split('\n').forEach((line, i) => {
      lines.push(line);
      origins.push({ keys: [...prefix, ...keys], row: i + 1 });
    });
  }
  emit(['preset'], '::: ' + b.preset + (b.columns ? ' columns=' + b.columns : '') + (b.unit ? ' unit=' + b.unit : ''));
  for (const key of ['layout', 'appearance', 'behavior'] as const) {
    if (b[key]) emit([key], '::' + key + ' ' + b[key]);
  }
  function add({ title, body, actions }: Partial<z.infer<typeof item>>, level: string, path: Path = [], tuple = false) {
    if (title) emit([...path, tuple ? 0 : 'title'], level + ' ' + title);
    if (body) emit([...path, tuple ? 1 : 'body'], body.trimEnd());
    if (actions) emit([...path, 'actions'], '::actions ' + actions);
  }
  add(b, '##');
  for (const [index, row] of (b.items ?? []).entries()) {
    add(Array.isArray(row) ? { title: row[0], body: row[1] } : row, '###', ['items', index], Array.isArray(row));
  }
  origins.push(undefined);
  return [...lines, ':::'].join('\n');
}

export function presetYaml(file: string, input: unknown, raw?: string) {
  const first = Array.isArray(input) ? input[0] : input;
  if (!first || typeof first !== 'object' || !Object.hasOwn(first, 'preset')) return;
  const result = Array.isArray(input) ? z.array(block).min(1).max(128).safeParse(input) : block.safeParse(input);
  if (!result.success) throw formatZodError(file, result.error, raw ? yamlLocation(file, raw) : undefined);
  const entries = Array.isArray(result.data) ? result.data : [result.data];
  const origins: Array<{ keys: Path; row: number } | undefined> = [];
  const at = raw ? yamlLocation(file, raw) : undefined;
  const locate: LineLocation = (line, column) => {
    const entry = origins[line - 1];
    return entry && at?.(entry.keys, entry.row, column);
  };
  return {
    title: entries[0]!.title,
    locate,
    content: entries.map((entry, index) => {
      if (index) origins.push(undefined);
      return markdown(entry, Array.isArray(input) ? [index] : [], origins);
    }).join('\n\n'),
  };
}
