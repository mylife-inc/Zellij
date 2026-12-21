import { CampaignClip } from '../sections/components/campaign-clip';
import { Fragment, jsx, jsxs } from 'react/jsx-runtime';
import { toJsxRuntime } from 'hast-util-to-jsx-runtime';
import type { ReactNode } from 'react';
import { publicAssetHref } from '../content/asset-href';
import { compilePreview } from '../content/document-preview';
import type { Site } from '../content/site';
import type { mdxComponents } from './components';
import { TabsClient } from './tabs-client';

/** Render the exact fence that is highlighted and copied in the other tab.
 * Keep the native document scroll container for pinned stories and film seeking. */
export async function DocumentPreview({
  source,
  site,
  children,
  components: base,
}: {
  source: string;
  site?: Site;
  children?: ReactNode;
  components: ReturnType<typeof mdxComponents>;
}) {
  const { tree, presentation } = await compilePreview(source);
  const components = {
    ...base,
    CampaignClip: ({ src, mobile }: React.ComponentProps<typeof CampaignClip>) =>
      <CampaignClip src={publicAssetHref(src, site?.config.basePath)}
        mobile={mobile && publicAssetHref(mobile, site?.config.basePath)} />,
    source: ({ srcSet, ...rest }: React.ComponentProps<'source'>) => (
      <source {...rest} srcSet={srcSet && publicAssetHref(srcSet, site?.config.basePath)} />
    ),
  };
  return (
    <TabsClient
      variant="document"
      panels={[
        {
          label: 'Preview',
          content: (
            <div className="zellij-preview-document">
              <div className="zellij-prose zel-document" data-layout={presentation.layout} data-campaign={presentation.campaign || undefined}>
                {toJsxRuntime(tree, { Fragment, jsx, jsxs, components })}
              </div>
            </div>
          ),
        },
        { label: 'Markdown source', content: children },
      ]}
    />
  );
}
