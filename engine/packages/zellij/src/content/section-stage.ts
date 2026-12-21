import type { Block, Settings } from './section-blocks';
import {
  localFilm,
  requireItems,
  splitPanels,
  takeCue,
  takePictures,
  type RenderItem,
} from './section-panels';

/** Keep text, pictures and headings as Markdown for the index, print and no-script readers. */
export function stageSource(block: Block, settings: Settings, render: RenderItem) {
  const { intro, panels, label } = splitPanels(block);
  const mode = block.variant;
  const motion = settings.motion === 'none' || settings.pin === 'none' ? 'none' : 'auto';
  const open = '<SectionStory label="' + label + '" motion="' + motion + '" mode="' + mode + '">';
  const close = '</SectionStory>';
  const art = '<div className="zs-stage-art">';
  const copy = '<div className="zs-stage-copy">';
  const images = takePictures(intro);
  if (mode === 'sequence') {
    if (images.length) images[0]!.line.fail('Put the pictures under individual scene headings.');
    requireItems(block, panels.length);
    return [
      '<div className="zs-stage-lead">',
      ...intro.map(render),
      '</div>',
      open,
      ...panels.flatMap(({ heading, items }) => {
        const pictures = takePictures(items);
        if (pictures.length !== 1) heading.line.fail('Provide one labelled picture for each scene.');
        return [art, pictures[0]!.source, '</div>', copy, render(heading), ...items.map(render), '</div>'];
      }),
      close,
    ];
  }
  if (mode !== 'reveal' && panels.length) panels[0]!.heading.line.fail('Use a single title for this story.');
  if (mode === 'exploded') {
    requireItems(block, images.length, 12);
    return [
      '<div className="zs-stage-lead">',
      ...intro.map(render),
      '</div>',
      open,
      '<div className="zs-stage-stack">',
      ...images.flatMap((image) => [art, image.source, '</div>']),
      '</div>',
      close,
    ];
  }
  if (images.length !== 1) block.line.fail('Provide one labelled opening picture.');
  if (mode === 'reveal') {
    if (!panels.length) block.line.fail('Add a subheading for the reading panel.');
    return [
      open,
      '<div className="zs-stage-cover">',
      art,
      images[0]!.source,
      '</div>',
      copy,
      ...intro.map(render),
      '</div>',
      '</div>',
      '<div className="zs-stage-sheet">',
      ...panels.flatMap(({ heading, items }) => [render(heading), ...items.map(render)]),
      '</div>',
      close,
    ];
  }
  const film = takeCue(intro, 'film', ['src', 'captions']);
  if (
    film &&
    !intro.some(
      (item) => (item.kind === 'text' || item.kind === 'actions') && /\[[^\]]+\]\([^)]+\)/.test(item.text),
    )
  ) {
    film.line.fail('Provide a descriptive transcript link for the film.');
  }
  return [
    open,
    '<div className="zs-stage-cover">',
    art,
    images[0]!.source,
    '</div>',
    ...(film ? ['<SectionFilm mode="portal" label="' + label + '" ' + localFilm(film) + ' />'] : []),
    copy,
    ...intro.map(render),
    '</div>',
    '</div>',
    close,
  ];
}
