import { ProductCollection, type CollectionItem } from '../sections/components/product-collection';
import { ModelTable, type ModelRow } from '../sections/components/section-comparisons';
import { FilmDetail } from '../sections/components/film-detail';
import { Children, isValidElement, type ReactNode } from 'react';
import { ZellijContentError } from '../errors';
import { LinkedPanels, type LinkedPanel } from '../sections/components/linked-panels';
import { viewAreas } from '../content/view-areas';
import { publicAssetHref } from '../content/asset-href';
import { StoryStage, type StageMode } from '../sections/components/story-stage';
import { StoryScroll } from '../sections/components/story-scroll';


/** Keep authored children as nodes. Only data attributes from the checked
 * section lowering identify slots, so heading IDs and inline formatting survive. */
export function SectionCollection({ label, mode, look, details, motion, children }: {
  label: string; mode: 'rail' | 'pairs' | 'faq'; look: string; details: string; motion: string; children?: ReactNode;
}) {
  const items: CollectionItem[] = [];
  Children.forEach(children, child => {
    if (!isValidElement<{ 'data-label': string; 'data-group': string; children: ReactNode }>(child)) return;
    const slots = new Map<string,ReactNode>();
    Children.forEach(child.props.children, slot => {
      if (isValidElement<{ 'data-slot': string }>(slot)) slots.set(slot.props['data-slot'],slot);
    });
    if (!child.props['data-label'] || !slots.has('title')) throw new ZellijContentError('Missing collection title.');
    items.push({
      label: decodeURIComponent(child.props['data-label']),
      group: decodeURIComponent(child.props['data-group'] ?? ''),
      title: slots.get('title'), picture: slots.get('picture'), copy: slots.get('copy'), detail: slots.get('detail'),
    });
  });
  if (items.length < 2 || !['rail', 'pairs', 'faq'].includes(mode)) throw new ZellijContentError('Invalid item collection.');
  return <ProductCollection items={items} label={decodeURIComponent(label)} mode={mode} cinema={look === 'cinema'} details={details} motion={motion}/>;
}

export function SectionSwitch({ label, mode, wrap, details, children }: {
  label: string; mode: string; wrap: string; details: string; children?: ReactNode;
}) {
  const panels: LinkedPanel[] = [];
  let backdrop: ReactNode;
  Children.forEach(children, child => {
    if (!isValidElement<Record<string, string>>(child)) return;
    if (child.props['data-backdrop']) backdrop = child;
    else if (child.props['data-choice']) panels.push({
      label: decodeURIComponent(child.props['data-choice']), swatch: child.props['data-swatch'],
      x: child.props['data-x'], y: child.props['data-y'], content: child,
    });
  });
  if (panels.length < 2) throw new ZellijContentError('A selector needs at least two options.');
  return <LinkedPanels label={decodeURIComponent(label)} mode={mode} wrap={wrap}
    details={details} backdrop={backdrop} panels={panels} />;
}

export function SectionViews({ areas, children }: { areas: string; children?: ReactNode }) {
  const pictures = Children.toArray(children).filter(isValidElement);
  const style = viewAreas(areas, pictures.length);
  if (!style) throw new ZellijContentError('Invalid section view areas.');
  return <div className="zs-views" style={style}>
    {pictures.map((picture, i) => <div key={i} style={{ gridArea: 'v' + (i + 1) }}>{picture}</div>)}
  </div>;
}

export function SectionStory({ label, mode, motion, children }: { label: string; mode?: StageMode; motion: string; children: ReactNode }) {
  if (mode) return <StoryStage mode={mode} label={decodeURIComponent(label)} motion={motion}>{children}</StoryStage>;
  return <StoryScroll label={decodeURIComponent(label)} distance={0.8} mediaSide="end"
    motion={motion === 'none' ? 'none' : 'expressive'}>{children}</StoryScroll>;
}

export function SectionFilm({ basePath, src, captions, label, start, end, language, mode }: {
  basePath: string; src: string; captions: string; label: string; start?: string; end?: string; language: string; mode?: string;
}) {
  const video = <video preload="none" controls playsInline muted={start !== undefined || mode === 'portal'}
    src={publicAssetHref(src, basePath) + (start !== undefined ? '#t=' + start + ',' + end : '')}
    data-story-video={start !== undefined ? 'true' : undefined}
    data-start={start} data-end={end} aria-label={decodeURIComponent(label)}>
    <track kind="captions" src={publicAssetHref(captions, basePath)} srcLang={language} default={mode !== 'portal'} />
  </video>;
  return start !== undefined || mode === 'portal' ? video : <FilmDetail label={decodeURIComponent(label)}>{video}</FilmDetail>;
}

export function ModelColumns({ names, count, label, children }: {
  names: string; count: string; label: string; children?: ReactNode;
}) {
  const groups: {heading: ReactNode; rows: ModelRow[]}[] = [];
  let heading: ReactNode;
  function elements(nodes: ReactNode) {
    return Children.toArray(nodes).filter(child => isValidElement<{children: ReactNode}>(child));
  }
  for (const item of elements(children)) {
    if (item.type !== 'table') { heading = item; continue; }
    const rows = elements(item.props.children).flatMap(part => elements(part.props.children))
      .map(row => elements(row.props.children).map(cell => cell.props.children));
    if (!heading || !rows.length) throw new ZellijContentError('A model group needs a labelled table.');
    groups.push({ heading, rows });
    heading = null;
  }
  const labels: unknown = JSON.parse(decodeURIComponent(names));
  if (!Array.isArray(labels) || !labels.every(name => typeof name === 'string') ||
    !groups.length || !['2', '3'].includes(count) || labels.length < Number(count)) {
    throw new ZellijContentError('Invalid model comparison.');
  }
  return <ModelTable names={labels} count={Number(count)} label={decodeURIComponent(label)} groups={groups} />;
}
