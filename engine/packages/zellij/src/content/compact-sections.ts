import { ZellijContentError } from '../errors';
import { getSection } from '../sections/registry';

type Fields = Record<string, unknown>;

// Only opt in when the author names a registered section instead of using type.
// The normal registry still owns validation, defaults, and reference checking.
export function titleField(type: string) {
  if (['hero', 'hero-split', 'showcase', 'cta-banner'].includes(type)) return 'headline';
  return type === 'compose' ? 'label' : 'heading';
}

// A positional row can always be exchanged for a full object in the same list.
const lists = new Map<string, [string, ...string[]]>([
  ['feature-grid', ['items', 'icon', 'title', 'body', 'href']],
  ['bento-grid', ['items', 'title', 'body', 'image', 'span', 'href']],
  ['card-carousel', ['items', 'title', 'body', 'image', 'href', 'eyebrow']],
  ['faq', ['items', 'question', 'answer']],
  ['steps-panel', ['steps', 'title', 'body']],
  ['timeline', ['items', 'date', 'title', 'body', 'icon', 'image']],
  ['stats-band', ['stats', 'value', 'label', 'prefix', 'suffix']],
  ['team-grid', ['people', 'name', 'role', 'bio', 'photo', 'links']],
  ['gallery', ['items', 'image', 'alt', 'caption']],
  ['media-accordion', ['items', 'title', 'body', 'image', 'alt', 'caption']],
  ['testimonial', ['quotes', 'quote', 'author', 'role', 'avatar']],
  ['zigzag', ['rows', 'title', 'body', 'image', 'align', 'cta']],
  ['promo-grid', ['items', 'title', 'body', 'image', 'alt', 'eyebrow']],
  ['pricing-table', ['tiers', 'name', 'price', 'period', 'description', 'features', 'cta']],
  ['matrix', ['rows', 'label', 'cells', 'description']],
  ['code-cards', ['cards', 'title', 'code', 'body', 'eyebrow']],
]);

function fail(file: string, message: string): never {
  throw new ZellijContentError(file + ': ' + message, file);
}

function put(file: string, target: Fields, key: string, value: unknown) {
  if (Object.hasOwn(target, key)) fail(file, 'Duplicate field "' + key + '".');
  target[key] = value;
}

function row(file: string, value: unknown, fields: string[]): unknown {
  const cells: unknown = typeof value === 'string' ? value.split(/\s+\|\s+/) : value;
  if (!Array.isArray(cells)) return cells;
  if (!cells.length || cells.length > fields.length)
    fail(file, 'Expected a row in this order: ' + fields.join(' | ') + '.');
  return Object.fromEntries(fields.flatMap((key, i) => cells[i] == null ? [] : [[key, cells[i]]]));
}

function expandRow(file: string, value: unknown, columns: string[]) {
  const record = row(file, value, columns);
  if (record === null || typeof record !== 'object') return record;
  const item: Fields = { ...record };
  if (typeof item.cta === 'string') {
    const entries = links(file, item.cta);
    if (entries.length !== 1) fail(file, 'Expected one card action.');
    item.cta = entries[0];
  }
  if (typeof item.links === 'string') item.links = links(file, item.links);
  if (typeof item.features === 'string') item.features = item.features.split(/\s+\|\s+/);
  return item;
}

function iconLabel(value: string) {
  const icon = /^:([a-z0-9-]+):\s+(.+)$/.exec(value);
  return icon ? { icon: icon[1], label: icon[2]! } : { label: value };
}

function links(file: string, value: string) {
  const result: { label: string; href: string }[] = [];
  let rest = value.trim();
  while (rest) {
    const link = /^\[([^\[\]]+?)\s+::\s+([^\]\s]+)\]/.exec(rest)
      ?? /^\[([^\[\]]+)\]\(([^()\s]+)\)/.exec(rest);
    if (!link || !link[1]!.trim()) fail(file, 'Expected [label :: destination] or [label](destination).');
    result.push({ label: link[1]!.trim(), href: link[2]! });
    rest = rest.slice(link[0].length).trimStart();
  }
  if (!result.length) fail(file, 'Expected at least one link.');
  return result;
}

function actionsFor(file: string, type: string, value: string) {
  const actions = links(file, value).map((link, i) => ({ ...link, style: i ? 'ghost' : 'primary' }));
  if (type === 'showcase' && actions.length !== 1) fail(file, 'A showcase accepts one action.');
  return type === 'showcase' ? actions[0] : actions;
}

export function compactYaml(file: string, raw: Fields): Fields {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || Object.hasOwn(raw, 'type')) return raw;
  const names = Object.keys(raw).filter(key => getSection(key));
  if (!names.length) return raw;
  if (names.length > 1) fail(file, 'Use one section per file.');
  const type = names[0]!;
  const { [type]: title, ...fields } = raw;
  if (title != null) put(file, fields, titleField(type), title);
  if (type === 'compose') fields.version ??= 1;
  if (type === 'media-accordion' && fields.heading) fields.label ??= fields.heading;

  const spec = lists.get(type);
  if (spec) {
    const [key, ...columns] = spec;
    const values = fields[key];
    if (Array.isArray(values)) fields[key] = values.map((entry, i) => expandRow(file + ' ' + key + '[' + i + ']', entry, columns));
  }
  if (type === 'matrix' && Array.isArray(fields.columns)) {
    fields.columns = fields.columns.map(label => typeof label === 'string' ? { label } : label);
  }
  if (Object.hasOwn(fields, 'gradient')) {
    put(file, fields, 'titleGradient', fields.gradient === true ? ['accent', 'fg'] : fields.gradient);
    delete fields.gradient;
  }
  if (typeof fields.terminal === 'string') fields.terminal = { body: fields.terminal };
  if (type === 'hero-split') {
    if (typeof fields.badge === 'string') {
      const badge = iconLabel(fields.badge);
      if (badge.icon) put(file, fields, 'badgeIcon', badge.icon);
      fields.badge = badge.label;
    }
    const values = typeof fields.highlights === 'string' ? fields.highlights.split(/\s+\|\s+/) : fields.highlights;
    if (Array.isArray(values)) fields.highlights = values.map(value => typeof value === 'string' ? iconLabel(value) : value);
  }
  if (typeof fields.actions === 'string') {
    put(file, fields, 'cta', actionsFor(file, type, fields.actions));
    delete fields.actions;
  }
  return { type, ...fields };
}

// A heading and a paragraph name the two most important fields of each card.
const cards = new Map<string, [string, string]>([
  ['feature-grid', ['title', 'body']],
  ['bento-grid', ['title', 'body']],
  ['card-carousel', ['title', 'body']],
  ['steps-panel', ['title', 'body']],
  ['code-cards', ['title', 'body']],
  ['media-accordion', ['title', 'body']],
  ['promo-grid', ['title', 'body']],
  ['timeline', ['title', 'body']],
  ['zigzag', ['title', 'body']],
  ['faq', ['question', 'answer']],
  ['team-grid', ['name', 'bio']],
  ['pricing-table', ['name', 'description']],
  ['matrix', ['label', 'description']],
  ['testimonial', ['author', 'quote']],
]);

interface Card {
  source: string;
  fields: Fields;
  lines: string[];
  copy: string;
}

function startCard(file: string, type: string, title: string): Card {
  const spec = cards.get(type);
  if (!spec) return fail(file, 'Use list rows for this type.');
  const [key, copy] = spec;
  const { label, icon } = key === 'title' ? iconLabel(title) : { label: title };
  const targets = key === 'title' && /^\[[^\]]+(?:\]\(|\s+::\s+)/.test(label) ? links(file, label) : [];
  if (targets.length > 1) fail(file, 'Expected a single card link.');
  const fields: Fields = { [key]: targets[0]?.label ?? label };
  if (icon) fields.icon = icon;
  if (targets[0]) fields.href = targets[0].href;
  return { fields, source: file, copy, lines: [] };
}

function cardOption(file: string, target: Fields, key: string, value: string) {
  if (key === 'options') {
    for (const pair of value.trim().split(/\s+/)) {
      const match = /^(span|background|width|height|align|tone|focus|scrim|featured|highlighted)=([a-z0-9.-]+)$/.exec(pair);
      if (!match) return fail(file, 'Expected a card option such as span=wide.');
      const [, name, option] = match;
      put(file, target, name!, name === 'scrim' ? Number(option)
        : option === 'true' ? true : option === 'false' ? false : option);
    }
  } else if (key === 'links' || key === 'actions') {
    const entries = links(file, value);
    if (key === 'actions' && entries.length !== 1) fail(file, 'Expected one card action.');
    put(file, target, key === 'links' ? 'links' : 'cta', key === 'links' ? entries : entries[0]);
  } else if (key === 'features' || key === 'cells') {
    put(file, target, key, value.split(/\s+\|\s+/));
  } else {
    put(file, target, key, value);
  }
}

// Recognise only a whole, named section file. Existing universal hero/gallery
// blocks, guide paragraphs, and code samples keep their original semantics.
export function compactMarkdown(file: string, data: Fields, content: string, raw: string): Fields | undefined {
  if (!content.trimStart().startsWith(':::')) return;
  const lines = content.trim().split(/\r?\n/);
  const open = /^:::\s+(native\s+)?([a-z][a-z0-9-]*)(?:\s+(.+))?$/.exec(lines[0]!);
  if (!open) return;
  const type = open[2]!;
  if (!open[1] && (['hero', 'gallery'].includes(type) || !getSection(type))) return;
  const offset = raw.slice(0, raw.length - content.trimStart().length).split('\n').length;
  const at = (i: number) => file + ':' + (offset + i);
  if (!getSection(type)) fail(at(0), 'Unknown section "' + type + '".');
  if (lines.at(-1) !== ':::') fail(at(0), 'Close the section with ::: on its own line.');
  if (Object.hasOwn(data, 'type') || Object.hasOwn(data, type)) fail(at(0), 'Declare the section type only once.');
  const fields = { ...data };
  for (const word of open[3]?.trim().split(/\s+/) ?? []) {
    if (word === 'gradient') put(at(0), fields, 'gradient', true);
    else if (/^columns=\d+$/.test(word)) put(at(0), fields, 'columns', Number(word.slice(8)));
    else if (type === 'hero-split' && ['left', 'right'].includes(word)) put(at(0), fields, 'media', word);
    else fail(at(0), 'Unknown option "' + word + '". Use front matter for other fields.');
  }

  const spec = lists.get(type);
  const rows: unknown[] = [];
  const intro: string[] = [];
  let card: Card | undefined;
  function finishCard() {
    if (!card) return;
    const body = card.lines.join('\n').trim();
    if (body) put(card.source, card.fields, card.copy, body);
    rows.push(card.fields);
    card = undefined;
  }

  for (let i = 1; i < lines.length - 1; i++) {
    const line = lines[i]!;
    if (type === 'markdown-prose') { intro.push(line); continue; }
    const fence = /^```(terminal|code)(?:\s+(.+))?$/.exec(line);
    const heading = /^(#{1,3})\s+(.+)$/.exec(line);
    const directive = /^::(badge|actions|highlights|eyebrow|caption|visual|image|src|poster|command|options|price|period|role|date|photo|avatar|links|features|cells|alt|footnote)\s+(.+)$/.exec(line);
    if (fence) {
      const end = lines.indexOf('```', i + 1);
      if (end < 0) fail(at(i), 'Close the ' + fence[1] + ' block with ```.');
      const text = lines.slice(i + 1, end).join('\n');
      const body = text ? text + '\n' : '';
      if (fence[1] === 'terminal') {
        put(at(i), fields, 'terminal', { title: fence[2] ?? 'terminal', body });
      } else {
        if (!card || type !== 'code-cards') return fail(at(i), 'Put a code fence under a code card heading.');
        put(at(i), card.fields, 'code', { ...(fence[2] && { title: fence[2] }), body });
      }
      i = end;
    } else if (directive) {
      const [, key, value] = directive;
      if (card && key !== 'footnote' && !(key === 'caption' && type === 'steps-panel')) {
        cardOption(at(i), card.fields, key!, value!);
      } else if (key === 'actions') put(at(i), fields, 'cta', actionsFor(at(i), type, value!));
      else put(at(i), fields, key!, value!);
    } else if (line.startsWith('::') || line.startsWith('```')) {
      fail(at(i), 'Unexpected directive or fence in a named section.');
    } else if (heading && heading[1] === '###') {
      finishCard();
      card = startCard(at(i), type, heading[2]!);
    } else if (heading) {
      put(at(i), fields, titleField(type), heading[2]!);
    } else if (line.startsWith('- ') && (spec || type === 'logo-strip')) {
      finishCard();
      rows.push(spec ? row(at(i), line.slice(2), spec.slice(1)) : line.slice(2));
    } else {
      (card?.lines ?? intro).push(line);
    }
  }
  finishCard();
  if (rows.length) put(file, fields, spec?.[0] ?? 'logos', rows);
  const text = intro.join('\n').trim();
  if (text) {
    const key = ['markdown-prose', 'showcase', 'cta-banner', 'media-panel'].includes(type)
      ? 'body' : type === 'video-embed' ? 'caption' : 'subhead';
    put(file, fields, key, text);
  }
  return compactYaml(file, { [type]: null, ...fields });
}
