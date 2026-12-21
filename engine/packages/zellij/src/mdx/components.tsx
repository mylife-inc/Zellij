import { ImageWipe } from '../sections/components/section-comparisons';
import { SectionCollection, SectionSwitch, SectionViews, SectionStory, ModelColumns, SectionFilm } from './section-controls';
import { BenchmarkChart } from '../sections/components/benchmark-chart';
import Link from 'next/link';
import { Children, isValidElement, type AnchorHTMLAttributes, type ImgHTMLAttributes, type ReactNode } from 'react';

import { Callout } from './callout';
import { Mermaid } from './mermaid';
import { Proof, Theorem } from './theorem';
import { Card, CardGrid } from './card';
import { DocumentPreview } from './document-preview';
import { CodeBlock } from './code-block';
import { Screenshot } from './screenshot';
import { SectionPreview, type SectionPreviewProps } from './section-preview';
import { Step, Steps } from './steps';
import { CodeGroup, Tab, Tabs } from './tabs';
import { ASSET_PUBLIC_PREFIX, isExternal, withBasePath } from '../content/paths';
import { publicAssetHref } from '../content/asset-href';
import type { Site } from '../content/site';
import { ZellijContentError } from '../errors';

/** Page links use Next navigation; public assets must be opened by the browser. */
function MdxLink({ href, children, basePath, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { basePath: string }) {
  if (!href) return <a {...rest}>{children}</a>;

  if (href.startsWith(`${ASSET_PUBLIC_PREFIX}/`)) {
    return <a href={withBasePath(href, basePath)} {...rest}>{children}</a>;
  }

  if (isExternal(href) || href.startsWith('#')) {
    const externalProps = isExternal(href)
      ? { target: '_blank', rel: 'noreferrer noopener' as const }
      : {};
    return (
      <a href={href} {...externalProps} {...rest}>
        {children}
      </a>
    );
  }

  return (
    <Link href={href} {...rest}>
      {children}
    </Link>
  );
}

/**
 * Headings get a hover anchor so readers can link to any section. Ids come from
 * rehype-slug, matching the TOC.
 */
function containsLink(children: ReactNode): boolean {
  return Children.toArray(children).some(child => isValidElement<{ href?: unknown; children?: ReactNode }>(child) &&
    (typeof child.props.href === 'string' || containsLink(child.props.children)));
}

function heading(Tag: 'h2' | 'h3' | 'h4') {
  return function Heading({ id, children }: { id?: string; children?: ReactNode }) {
    if (!id) return <Tag>{children}</Tag>;
    if (containsLink(children)) return (
      <Tag id={id} className="zellij-heading">
        {children}<a className="zellij-heading-anchor" href={`#${encodeURIComponent(id)}`} aria-label="Link to this heading">
          <span className="zellij-heading-mark" aria-hidden="true">#</span>
        </a>
      </Tag>
    );
    return (
      <Tag id={id} className="zellij-heading">
        <a className="zellij-heading-anchor" href={`#${encodeURIComponent(id)}`}>
          {children}
          <span className="zellij-heading-mark" aria-hidden="true">#</span>
        </a>
      </Tag>
    );
  };
}

/**
 * The component set available in every guide file without imports (spec §7.2).
 *
 * A factory rather than a constant, because MDX components receive nothing from
 * the page they render in and two of them need it: `<Screenshot>` has to bake
 * the basePath into its `next/image` source, and `<SectionPreview>` needs the
 * site to look an example up and to render it.
 */
export function mdxComponents(site?: Site) {
  const basePath = site?.config.basePath ?? '';
  return {
    a: (props: AnchorHTMLAttributes<HTMLAnchorElement>) => <MdxLink {...props} basePath={basePath} />,
    // Markdown images use ordinary <img>, so Next cannot add basePath for
    // them. Fingerprint imported public asset URLs too, so a reload cannot
    // reuse a browser-cached image after preparation changes its bytes.
    img: ({ src, ...props }: ImgHTMLAttributes<HTMLImageElement>) => (
      <img
        {...props}
        src={
          typeof src === 'string'
            ? publicAssetHref(src, basePath)
            : src
        }
      />
    ),
    pre: CodeBlock,
    DocumentPreview: ({source, children}: {source: string; children?: ReactNode}): ReactNode =>
      <DocumentPreview source={source} site={site} components={mdxComponents(site)}>{children}</DocumentPreview>,
    h2: heading('h2'),
    h3: heading('h3'),
    h4: heading('h4'),
    BenchmarkChart,
    SectionCollection, SectionSwitch, SectionViews, SectionStory, ModelColumns, ImageWipe,
    SectionFilm: (props: Omit<Parameters<typeof SectionFilm>[0], 'basePath' | 'language'>) =>
      <SectionFilm {...props} basePath={basePath} language={site?.config.language ?? 'en'} />,
    Callout,
    Steps,
    Step,
    Tabs,
    Tab,
    CodeGroup,
    Card,
    CardGrid,
    Theorem,
    Proof,
    // Emitted by `rehypeMermaid` in place of a ```mermaid fence. A custom tag
    // rather than a `<div>` precisely so it can be claimed here.
    'mermaid-diagram': Mermaid,
    Screenshot: (props: Parameters<typeof Screenshot>[0]) => (
      <Screenshot basePath={basePath} {...props} />
    ),
    SectionPreview: (props: SectionPreviewProps) => {
      if (!site) {
        throw new ZellijContentError(
          '<SectionPreview> needs the site in scope, and this MDX was compiled without it.',
        );
      }
      return <SectionPreview site={site} {...props} />;
    },
  };
}

export type MdxComponents = ReturnType<typeof mdxComponents>;
