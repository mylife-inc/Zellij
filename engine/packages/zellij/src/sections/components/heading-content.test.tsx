import { beforeAll, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import path from 'node:path';
import { FolderContentSource, loadSite, type Site } from '../../content';
import { validateSection } from '../../content/model-schema';
import { FeatureGrid } from './feature-grid';
import { StepsPanel } from './steps-panel';
import { Faq } from './faq';
import { HeroSplit } from './hero-split';

let site: Site;
const warnings: string[] = [];
beforeAll(async () => {
  site = await loadSite(new FolderContentSource({
    contentDir: path.resolve('../../tests/browser/content'),
    onWarning: message => warnings.push(message),
  }));
});

it('retains authored labels and the FAQ introduction through schema validation and rendering', () => {
  expect(warnings).toEqual([]);
  const sections = [
    { type: 'feature-grid', eyebrow: 'Features', items: [{ title: 'Search' }] },
    { type: 'steps-panel', eyebrow: 'Build', steps: [{ title: 'Write' }, { title: 'Render' }], terminal: { body: 'zel build' } },
    { type: 'faq', eyebrow: 'Questions', subhead: 'Read [the guide](/guide/faq) before installing.',
      items: [{ question: 'When?', answer: 'Today.' }] },
  ].map(raw => validateSection('headings.yaml', raw, message => warnings.push(message)));
  const html = sections.map(section => {
    switch (section.type) {
      case 'feature-grid': return renderToStaticMarkup(<FeatureGrid site={site} section={section} defaultMotion="none" />);
      case 'steps-panel': return renderToStaticMarkup(<StepsPanel site={site} section={section} defaultMotion="none" />);
      case 'faq': return renderToStaticMarkup(<Faq site={site} section={section} defaultMotion="none" />);
      default: return '';
    }
  }).join('\n');
  expect(warnings).toEqual([]);
  for (const label of ['Features', 'Build', 'Questions']) {
    expect(html).toContain(`<p class="zellij-eyebrow">${label}</p>`);
  }
  expect(html).toContain('href="/guide/faq"');
  expect(html).toContain('before installing.');
});

it('keeps the comma inside the authored hero highlight label', () => {
  const section = validateSection('hero.yaml', {
    type: 'hero-split', headline: 'A studio', highlights: [{ label: 'Free, forever' }], terminal: { body: 'zel build' },
  });
  if (section.type !== 'hero-split') throw new Error('Expected split hero');
  expect(renderToStaticMarkup(<HeroSplit site={site} section={section} defaultMotion="none" />)).toContain('Free, forever');
});
