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

function markdown(b: Block) {
  const lines = ['::: ' + b.preset + (b.columns ? ' columns=' + b.columns : '') + (b.unit ? ' unit=' + b.unit : '')];
  for (const key of ['layout', 'appearance', 'behavior'] as const) {
    if (b[key]) lines.push('::' + key + ' ' + b[key]);
  }
  function add({ title, body, actions }: Partial<z.infer<typeof item>>, level: string) {
    if (title) lines.push(level + ' ' + title);
    if (body) lines.push(body.trimEnd());
    if (actions) lines.push('::actions ' + actions);
  }
  add(b, '##');
  for (const row of b.items ?? []) {
    add(Array.isArray(row) ? { title: row[0], body: row[1] } : row, '###');
  }
  return [...lines, ':::'].join('\n');
}

export function presetYaml(file: string, input: unknown, raw?: string) {
  const first = Array.isArray(input) ? input[0] : input;
  if (!first || typeof first !== 'object' || !Object.hasOwn(first, 'preset')) return;
  const result = z.array(block).min(1).max(128).safeParse(Array.isArray(input) ? input : [input]);
  if (!result.success) {
    const locate = raw && yamlLocation(file, raw);
    throw formatZodError(file, result.error, locate ? keys =>
      locate(Array.isArray(input) ? keys : keys.slice(1)) : undefined);
  }
  return {
    title: result.data[0]!.title,
    content: result.data.map(markdown).join('\n\n'),
  };
}
