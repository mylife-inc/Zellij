import type { Block, Item, Settings } from './section-blocks';
import {
  nonempty,
  requireItems,
  splitPanels,
  takeCue,
  takePictures,
  type RenderItem,
} from './section-panels';

// Lift only direct children. Headings inside nested sections belong to those sections.
// Text stays Markdown all the way to the normal guide parser and search index.
export function collectionSource(block: Block, settings: Settings, render: RenderItem) {
  const { intro, panels, label } = splitPanels(block);
  requireItems(block, panels.length);
  const rail = settings.layout === 'rail';
  const paired = !rail && settings.select === 'one';
  const groups = new Set<string>();
  let grouped = 0;
  const cards = panels.map(({ heading, label: name, items }) => {
    const group = rail ? takeCue(items, 'group', ['name']) : undefined;
    if (group) {
      const title = group.options.name!.trim();
      if (!title || title.toLowerCase() === 'all' || title.length > 48)
        group.line.fail('Use a short group name other than All.');
      groups.add(title);
      grouped++;
    }
    const split = items.findIndex((item) => item.kind === 'cue' && item.name === 'more');
    const detail = split === -1 ? [] : items.splice(split);
    const cue = detail.shift();
    if (cue && (!rail || cue.kind !== 'cue' || Object.keys(cue.options).length || !detail.some(nonempty))) {
      cue.line.fail('Use more without options before the extra card content.');
    }
    if (settings.look === 'features' && !cue)
      heading.line.fail('Each feature card needs a more directive and detail content.');
    const pictures = takePictures(items);
    if (
      pictures.length > 1 ||
      ((paired || ['shortcuts', 'cinema', 'editorial'].includes(settings.look!)) && pictures.length !== 1)
    ) {
      heading.line.fail('Use one labelled picture per item.');
    }
    if (!items.some(nonempty) && (!rail || !pictures.length || !cue))
      heading.line.fail('Give each item a description or action.');
    if (settings.look === 'shortcuts' && !items.some((item) => item.kind === 'actions'))
      heading.line.fail('Give each shortcut an action link.');
    const slot = (role: string, rows: string[]) =>
      rows.length ? ['<div data-slot="' + role + '">', ...rows, '</div>'] : [];
    return [
      '<div data-label="' +
        encodeURIComponent(name) +
        '" data-group="' +
        encodeURIComponent(group?.options.name?.trim() ?? '') +
        '">',
      ...slot('title', [render(heading)]),
      ...slot(
        'picture',
        pictures.map((image) => image.source),
      ),
      ...slot('copy', items.map(render)),
      ...slot('detail', detail.map(render)),
      '</div>',
    ].join('\n');
  });
  if (groups.size && (groups.size < 2 || grouped !== cards.length)) {
    block.line.fail('Use at least two groups and give each card a group.');
  }
  const mode = rail ? 'rail' : paired ? 'pairs' : 'faq';
  return [
    ...intro.map(render),
    '<SectionCollection label="' +
      label +
      '" mode="' +
      mode +
      '" look="' +
      (settings.look ?? 'plain') +
      '" details="' +
      (settings.details ?? 'panel') +
      '" motion="' +
      (settings.motion ?? 'auto') +
      '">',
    ...cards,
    '</SectionCollection>',
  ];
}

export function splitSource(block: Block, render: RenderItem) {
  const copy: Item[] = [...block.children];
  const media = takePictures(copy);
  if (media.length !== 1 || !copy.some(nonempty))
    block.line.fail('A split needs copy and one labelled image.');
  return [
    '<div className="zs-split">',
    '<div>',
    ...copy.map(render),
    '</div>',
    '<div>',
    media[0]!.source,
    '</div>',
    '</div>',
  ];
}

export function checkLayout(block: Block, settings: Settings) {
  const { layout, look = 'plain' } = settings;
  const collection = layout === 'rail' || layout === 'accordion';
  if (block.preset === 'gallery' && (block.defaults.layout === 'rail') !== (layout === 'rail')) {
    block.line.fail('This gallery does not support the requested layout.');
  }
  if (
    collection &&
    block.preset !== 'section' &&
    !(layout === 'rail' && block.preset === 'gallery') &&
    !(layout === 'accordion' && block.variant === 'pairs')
  )
    block.line.fail('Use a plain section for this layout.');
  if (layout === 'split' && !['section', 'hero'].includes(block.preset))
    block.line.fail('Use a section or hero for split.');
  if (settings.side && layout !== 'split' && !(layout === 'accordion' && settings.select)) {
    block.line.fail('Media side is only available for split or paired content.');
  }
  const required = ['promos', 'metrics', 'directory', 'specs'].includes(look)
    ? 'grid'
    : ['lineup', 'features', 'cinema', 'editorial', 'shortcuts'].includes(look)
      ? 'rail'
      : 'stack';
  if (
    look !== 'plain' &&
    (layout !== required || (required === 'stack' && !['section', 'hero'].includes(block.preset)))
  ) {
    block.line.fail('The ' + look + ' appearance needs a ' + required + ' layout.');
  }
  if (
    (settings.controls === 'accordion' && layout !== 'accordion') ||
    (layout === 'accordion' && settings.controls && settings.controls !== 'accordion')
  ) {
    block.line.fail('Use accordion controls with an accordion layout.');
  }
}
