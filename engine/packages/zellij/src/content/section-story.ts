import type { Block, Settings } from './section-blocks';
import { stageSource } from './section-stage';
import { localFilm, requireItems, splitPanels, takeCue, takePictures, type RenderItem } from './section-panels';

export function storySource(block: Block, settings: Settings, render: RenderItem) {
  if (block.variant !== 'film' && block.variant !== 'layers') return stageSource(block, settings, render);
  const { intro, panels, label } = splitPanels(block);
  requireItems(block, panels.length);
  const film = block.variant === 'film' ? takeCue(intro, 'film', ['src', 'captions']) : undefined;
  if (block.variant === 'film' && !film) block.line.fail('Provide a film and caption track above the title.');
  if (film && !intro.some(item => item.kind === 'text' && /\[[^\]]+\]\([^)]+\)/.test(item.text))) {
    film.line.fail('Provide a transcript link above the first clip.');
  }
  const motion = settings.motion === 'none' || settings.pin === 'none' || settings.playback === 'manual' ? 'none' : 'auto';
  let lastEnd = 0;
  let previous = '';
  const scenes = panels.map(({ heading, items, label: name }) => {
    const images = takePictures(items);
    if (images.length !== 1) heading.line.fail('Provide one labelled still for each scene.');
    const still = images[0]!.source;
    const media: string[] = [];
    if (film) {
      const clip = takeCue(items, 'clip', ['start', 'end']);
      if (!clip) return heading.line.fail('A film scene needs a clip start and end.');
      const { start, end } = clip.options;
      if (![start, end].every(time => /^\d{1,7}(?:\.\d{1,3})?$/.test(time!)) ||
          Number(start) < lastEnd || Number(end) <= Number(start)) {
        clip.line.fail('Use increasing, non-overlapping clip times in seconds.');
      }
      lastEnd = Number(end);
      media.push('<div className="zs-poster">', still, '</div>',
        '<SectionFilm ' + localFilm(film) + ' label="' + encodeURIComponent(name) +
        '" start="' + start + '" end="' + end + '" />');
    } else {
      const layer = takeCue(items, 'layer', ['over', 'effect']);
      if (layer) {
        if (!previous || layer.options.over !== 'previous' || layer.options.effect !== 'fade') {
          layer.line.fail('Use layer over=previous effect=fade after an initial scene.');
        }
        media.push('<div className="zs-underlay" aria-hidden="true">', previous, '</div>');
      }
      media.push('<div className="zs-still">', still, '</div>');
      previous = still;
    }
    return ['<div className="zellij-story-scene">', '<div className="zellij-story-copy">',
      render(heading), ...items.map(render), '</div>', '<div className="zellij-story-media">',
      ...media, '</div>', '</div>'].join('\n');
  });
  return [...intro.map(render), '<SectionStory label="' + label + '" motion="' + motion + '">', ...scenes, '</SectionStory>'];
}
