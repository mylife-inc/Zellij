import type { Block, Settings } from './section-blocks';
import { localFilm, nonempty, requireItems, splitPanels, takeCue, takePictures, type RenderItem } from './section-panels';
import { viewAreas } from './view-areas';

export function linkedSource(block: Block, settings: Settings, render: RenderItem) {
  const { intro, panels, label } = splitPanels(block);
  const kind = block.variant;
  const gallery = block.preset === 'gallery';
  const frames = kind === 'turntable';
  const hotspots = kind === 'hotspots';
  const stops = kind === 'stops';
  const finishes = kind === 'finishes';
  const mode = gallery ? 'gallery' : hotspots ? 'points' : settings.controls ?? 'tabs';
  const backdrop = (frames || hotspots) ? takePictures(intro) : [];
  if (frames && panels.length) block.line.fail('Use one labelled frame per line with no item headings.');
  if (hotspots && backdrop.length !== 1) block.line.fail('Provide one image before the hotspot headings.');
  requireItems(block, frames ? backdrop.length : panels.length, frames ? 72 : 24);
  let views: number | undefined;
  const points = new Set<string>();
  const body = panels.map(({ heading, label, items }) => {
    let attrs = '';
    const swatch = takeCue(items, 'swatch', ['color']);
    if (mode === 'swatches' && !swatch) heading.line.fail('Add a swatch with color=#rrggbb.');
    if (swatch) {
      if (!finishes && mode !== 'swatches') swatch.line.fail('A swatch needs swatch controls.');
      if (!/^#[0-9a-f]{6}$/i.test(swatch.options.color!)) swatch.line.fail('Use a six-digit hex color.');
      attrs += ' data-swatch="' + swatch.options.color + '"';
    }
    if (hotspots) {
      const point = takeCue(items, 'point', ['x', 'y']);
      if (!point) return heading.line.fail('Give each detail a point with x and y percentages.');
      const { x, y } = point.options;
      if (![x, y].every(value => /^(?:100|[1-9]?\d)%$/.test(value!))) point.line.fail('Use point coordinates from 0% to 100%.');
      if (points.has(x + ',' + y)) point.line.fail('Duplicate point coordinates.');
      points.add(x + ',' + y);
      attrs += ' data-x="' + x + '" data-y="' + y + '"';
    }
    const film = kind === 'highlights' ? takeCue(items, 'film', ['src', 'captions']) : undefined;
    const images = takePictures(items);
    if ((stops || film) && images.length !== 1) heading.line.fail('Provide one labelled picture per stop or film.');
    if (finishes || settings.areas) {
      views ??= images.length;
      if (images.length !== views || views < 2 || views > 9) heading.line.fail('Give every choice the same 2–9 views.');
    }
    if (!images.length && !items.some(nonempty)) heading.line.fail('Each choice needs content.');
    const areas = settings.areas ?? (images.length === 3 ? '1 2 / 1 3' : images.map((_, i) => String(i + 1)).join(' '));
    if (images.length > 1 && !viewAreas(areas, images.length)) heading.line.fail('Use a rectangular view map covering each picture exactly once.');
    const media = images.length > 1
      ? ['<SectionViews areas="' + areas + '">', ...images.map(img => '<div>\n' + img.source + '\n</div>'), '</SectionViews>']
      : images.map(img => img.source);
    if (film) {
      if (!items.some(item => item.kind === 'text' && /\[[^\]]+\]\([^)]+\)/.test(item.text))) {
        film.line.fail('Include a transcript link for the film.');
      }
      media.push('<SectionFilm ' + localFilm(film) + ' label="' + encodeURIComponent(label) + '" />');
    }
    return ['<div data-choice="' + encodeURIComponent(label) + '"' + attrs + '>', render(heading),
      ...media, '', ...items.map(render), '</div>'].join('\n');
  });
  if (hotspots) body.unshift('<div data-backdrop="true">\n' + backdrop[0]!.source + '\n</div>');
  if (frames) {
    for (const image of backdrop) {
      body.push('<div data-choice="' + encodeURIComponent(image.alt) + '">\n' + image.source + '\n</div>');
    }
  }
  return [...intro.map(render), '<SectionSwitch label="' + label + '" mode="' + mode + '" wrap="' +
    (settings.wrap ?? 'auto') + '" details="' + (settings.details ?? 'panel') + '">', ...body, '</SectionSwitch>'];
}
