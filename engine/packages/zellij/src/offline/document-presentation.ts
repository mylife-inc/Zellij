import type { Element, Root, ElementContent } from 'hast';
import { z } from 'zod';
import { themeNameSchema } from '../config/schema';
import { ASSET_PUBLIC_PREFIX } from '../content/paths';

const art = z
  .object({
    mobile: z.string().min(1).optional(),
    ink: z.enum(['light', 'dark']).optional(),
    colors: z.record(z.string().min(1).max(64), z.string().regex(/^#[\da-f]{6}$/i)).optional(),
  })
  .strict();

export const presentationSchema = z
  .object({
    layout: z.enum(['article', 'showcase']).default('article'),
    theme: themeNameSchema.optional(),
    mode: z.enum(['system', 'light', 'dark']).optional(),
    navigation: z.boolean().default(false),
    images: z.record(z.string(), art).default({}),
  })
  .strict();

type Presentation = z.infer<typeof presentationSchema>;
type Media = z.infer<typeof art>;

function element(tagName: string, properties: Element['properties'], children: ElementContent[]): Element {
  return { type: 'element', tagName, properties, children };
}

// A plain section of Markdown links is still readable outside the page layout.
// Keep the home link and any icon links on the compact bar.
function navigation(root: Root) {
  const first = root.children[0];
  const invalid = () =>
    new Error('For navigation, start with a plain section containing one paragraph of links.');
  if (
    first?.type !== 'element' ||
    first.tagName !== 'section' ||
    first.properties['data-preset'] !== 'section'
  )
    throw invalid();
  const content = first.children.filter((node) => node.type !== 'text' || node.value.trim());
  const block = content[0];
  if (content.length !== 1 || block?.type !== 'element' || block.tagName !== 'p') throw invalid();
  const links: Element[] = [];
  for (const node of block.children) {
    if (node.type === 'text' && !node.value.trim()) continue;
    if (node.type !== 'element' || node.tagName !== 'a') throw invalid();
    links.push(node);
  }
  if (links.length < 2) throw invalid();
  const entries: Element[] = [];
  const icons: Element[] = [];
  for (const link of links.slice(1)) {
    const icon = link.children.some((node) => node.type === 'element' && node.tagName === 'img');
    (icon ? icons : entries).push(link);
  }
  const menu = entries.length
    ? [
        element('details', {}, [
          element('summary', { ariaLabel: 'Menu' }, [{ type: 'text', value: 'Menu' }]),
          element('div', {}, entries),
        ]),
      ]
    : [];
  root.children[0] = element('nav', { className: ['zel-document-nav'], ariaLabel: 'Primary' }, [
    element('div', {}, [
      links[0]!,
      element('div', { className: ['zel-nav-links'] }, entries),
      ...icons,
      ...menu,
    ]),
  ]);
}

/** Resolve alternate artwork through exactly the same local-file policy and
 * shared size budget as the original. Never treat metadata as HTML or CSS. */
export function presentationMedia(presentation: Presentation, asset: (url: string) => Promise<string>) {
  const entries = new Map(Object.entries(presentation.images));
  const used = new Set<string>();
  const pictures: Media[] = [];
  return {
    async register(src: string) {
      const key = src.startsWith(ASSET_PUBLIC_PREFIX + '/')
        ? 'assets/' + src.slice(ASSET_PUBLIC_PREFIX.length + 1)
        : src.replace(/^\.\//, '');
      const media = entries.get(key);
      if (!media) return;
      used.add(key);
      const mobile = media.mobile ? await asset(media.mobile) : undefined;
      return pictures.push({ ...media, mobile }) - 1;
    },
    apply(root: Root) {
      if (presentation.navigation) navigation(root);
      for (const key of entries.keys()) {
        if (!used.has(key)) throw new Error('No Markdown image uses presentation settings for ' + key);
      }
      function decorate(node: Element): Element {
        if (node.tagName !== 'img' || node.properties.dataArtwork === undefined) {
          node.children = node.children.map((c) => (c.type === 'element' ? decorate(c) : c));
          return node;
        }
        const media = pictures[Number(node.properties.dataArtwork)]!;
        delete node.properties.dataArtwork;
        if (media.ink) node.properties.dataInk = media.ink;
        const picture = media.mobile
          ? element('picture', {}, [
              element('source', { media: '(max-width: 734px)', srcSet: media.mobile }, []),
              node,
            ])
          : node;
        const colors = Object.entries(media.colors ?? {});
        if (!colors.length) return picture;
        if (colors.length > 24) throw new Error('An image can display at most 24 color samples.');
        const dots = colors.map(([title, value]) =>
          element('span', { title, style: 'background-color: ' + value }, []),
        );
        return element('span', { className: ['zel-palette-image'] }, [
          picture,
          element(
            'span',
            { className: ['zel-palette'], role: 'img', ariaLabel: colors.map(([name]) => name).join(', ') },
            dots,
          ),
        ]);
      }
      root.children = root.children.map((node) => (node.type === 'element' ? decorate(node) : node));
    },
  };
}
