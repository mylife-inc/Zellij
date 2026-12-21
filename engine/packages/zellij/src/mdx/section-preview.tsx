import { MDXRemote } from 'next-mdx-remote/rsc';

import type { Site } from '../content/site';
import { ZellijContentError } from '../errors';
import { SectionRenderer } from '../render/section-renderer';
import { CodeBlock } from './code-block';
import { mdxOptions } from './pipeline';
import { TabsClient } from './tabs-client';

export interface SectionPreviewProps {
  /** Name of a file under `examples/`, without the extension. */
  example: string;
  /** Overrides the label above the frame. Defaults to the section's type. */
  label?: string;
}

/**
 * Shows a documentation example twice: what an author writes, and what it
 * renders to.
 *
 * Show the source files verbatim. The content loader verifies that an
 * optional Markdown companion and its YAML example produce the same section.
 */
export async function SectionPreview({
  example,
  label,
  site,
}: SectionPreviewProps & { site: Site }) {
  const found = site.examples.get(example);

  if (!found) {
    const known = [...site.examples.keys()].sort();
    throw new ZellijContentError(
      `<SectionPreview example="${example}"> refers to no file under examples/.\n` +
        (known.length > 0
          ? `  Available: ${known.join(', ')}`
          : '  No examples/ directory was found in this content root.'),
    );
  }

  const options = await mdxOptions();
  const source = (text: string, language: string) => (
    <MDXRemote
      source={['~~~~' + language, text.trimEnd(), '~~~~'].join('\n')}
      components={{ pre: CodeBlock }}
      options={options}
    />
  );

  const preview = (
    // The frame is a viewport, not a page: the section inside it is full-width
    // by design and would otherwise bleed to the edges of the guide column.
    <div className="zellij-preview-frame">
      <SectionRenderer
        section={found.section}
        site={site}
        // Examples never animate. A reveal that waits for a scroll would leave
        // the frame blank until the reader happened to scroll it into view,
        // and a preview that appears empty reads as one that is broken.
        defaultMotion="none"
      />
    </div>
  );

  return (
    <figure className="zellij-section-preview" data-example={example}>
      <figcaption className="zellij-section-preview-label">
        {label ?? found.section.type}
      </figcaption>
      <TabsClient
        panels={[
          { label: 'Preview', content: preview },
          ...(found.markdown ? [{ label: 'Markdown', content: source(found.markdown, 'markdown') }] : []),
          { label: found.markdown ? 'YAML' : 'Source', content: source(found.source, 'yaml') },
        ]}
      />
    </figure>
  );
}
