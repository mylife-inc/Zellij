import { mediaPath } from '../offline/document-assets';
import { documentMarkup } from '../offline/document-markup';
import { assetUrl } from './paths';
import { ZellijContentError } from '../errors';

export async function compilePreview(source: string, onAsset?: (url: string) => void) {
  const { tree, presentation } = await documentMarkup('preview.md', source, async (url, kind) => {
    const { name } = mediaPath(url, kind);
    if (!name.startsWith('assets/')) throw new ZellijContentError('Preview media must be under assets/.');
    const href = assetUrl(name.split('/').map(encodeURIComponent).join('/'));
    onAsset?.(href);
    return href;
  });
  if (!tree || !presentation) throw new ZellijContentError('Missing preview markup.');
  return { tree, presentation };
}
