import type { Root, RootContent } from 'mdast';
import { ZellijContentError } from '../errors';

export function previewSource(node: {
  attributes?: unknown[];
  children?: Array<{ type: string; lang?: string | null; value?: unknown }>;
}) {
  const fence = node.children?.[0];
  if (
    node.attributes?.length ||
    node.children?.length !== 1 ||
    fence?.type !== 'code' ||
    !['md', 'markdown'].includes(fence.lang ?? '') ||
    typeof fence.value !== 'string'
  ) {
    throw new ZellijContentError('DocumentPreview requires one Markdown code fence and no attributes.');
  }
  return fence.value;
}

/** Capture literal Markdown before highlighting, without evaluating its contents as MDX. */
export function remarkDocumentPreviews() {
  return (tree: Root) => {
    function visit(node: Root | RootContent) {
      if (node.type === 'mdxJsxFlowElement' && node.name === 'DocumentPreview') {
        node.attributes.push({ type: 'mdxJsxAttribute', name: 'source', value: previewSource(node) });
      } else if ('children' in node) node.children.forEach(visit);
    }
    visit(tree);
  };
}
