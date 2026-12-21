import path from 'node:path';
import { unified } from 'unified';
import type { Root, RootContent } from 'mdast';
import type { Root as HtmlRoot } from 'hast';
import remarkParse from 'remark-parse';
import remarkMdx from 'remark-mdx';
import remarkRehype from 'remark-rehype';
import { parse as parseYaml } from 'yaml';
import { parseFrontmatter } from '../content/frontmatter';
import { formatZodError } from '../errors';
import { yamlLocation } from '../content/yaml-location';
import { presetYaml } from '../content/preset-yaml';
import { compileSectionSource } from '../content/section-authoring';
import { markdownProseSchema } from '../sections/schemas';
import { mdxOptions } from '../mdx/pipeline';
import { presentationSchema, presentationMedia } from './document-presentation';

const tags = new Set([
  'section',
  'div',
  'BenchmarkChart',
  'SectionSwitch',
  'SectionCollection',
  'SectionViews',
  'SectionStory',
  'ModelColumns',
  'ImageWipe',
  'SectionFilm',
]);
const literal =
  /^(?:className|data-[a-z-]+|aria-hidden|label|mode|wrap|details|areas|unit|views|motion|position|count|names|src|captions|start|end)$/;

function documentBody(file: string, raw: string) {
  if (/\.ya?ml$/i.test(file)) {
    const data = parseYaml(raw, { maxAliasCount: 0 });
    const presets = presetYaml(file, data, raw);
    if (presets) return { presentation: undefined, ...presets };
    const section = markdownProseSchema
      .pick({ type: true, heading: true, body: true })
      .strict()
      .safeParse(data);
    if (!section.success) throw formatZodError(file, section.error, yamlLocation(file, raw));
    if (section.data.heading && /[\r\n]/.test(section.data.heading)) throw new Error('Expected a single line heading.');
    return {
      presentation: undefined,
      title: section.data.heading,
      content: (section.data.heading ? '# ' + section.data.heading + '\n\n' : '') + section.data.body,
    };
  }
  const { data, content } = parseFrontmatter(raw);
  return {
    presentation: data.presentation,
    title: typeof data.title === 'string' ? data.title : undefined,
    content,
  };
}

// Never run MDX or generate JavaScript from author text. The only JSX nodes
// passed to the Markdown-to-HAST bridge are bounded, literal section elements.
export type DocumentMedia = (url: string, kind?: 'image' | 'video' | 'text') => Promise<string>;

export async function documentMarkup(file: string, raw: string, assets: DocumentMedia, print = false) {
  const { title, content, presentation: optionsFromFile } = documentBody(file, raw);
  const settings = presentationSchema.safeParse(optionsFromFile ?? {});
  if (!settings.success) {
    const locate = yamlLocation(file, raw);
    throw formatZodError(file, settings.error, keys => locate(['presentation', ...keys]));
  }
  const presentation = settings.data;
  if (!content.trim()) throw new Error('Empty document.');
  const source = await compileSectionSource(
    content,
    file,
    /\.ya?ml$/i.test(file) ? content : raw,
    print ? 'reading' : 'rich',
  );
  const { mdxOptions: options } = await mdxOptions();
  const parser = unified().use(remarkParse).use(remarkMdx).use(options.remarkPlugins);
  const root = parser.parse(source);
  const artwork = presentationMedia(presentation, assets);
  const replace: { start: number; end: number; text: string }[] = [];
  const links = new Set<string>();
  async function inspect(node: Root | RootContent): Promise<void> {
    const at = file + ':' + node.position?.start.line + ': ';
    if (node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement') {
      if (print || !node.name || !tags.has(node.name))
        throw new Error(at + 'Use built-in Zellij section syntax.');
      for (const attr of node.attributes) {
        if (
          attr.type !== 'mdxJsxAttribute' ||
          !(literal.test(attr.name) || (node.name === 'SectionCollection' && attr.name === 'look')) ||
          typeof attr.value !== 'string'
        ) {
          throw new Error(at + 'Only literal section attributes are supported.');
        }
        if (attr.name === 'src' || attr.name === 'captions') {
          if (node.name !== 'SectionFilm') throw new Error(at + 'Unexpected media attribute.');
          attr.value = await assets(attr.value, attr.name === 'src' ? 'video' : 'text');
        }
      }
    } else if (node.type.startsWith('mdx') || node.type === 'html') {
      throw new Error(at + 'Expressions, imports, exports and raw HTML are not supported.');
    } else if (node.type === 'link' || node.type === 'definition') {
      // Standalone pages can form a small offline site. No directories, protocols,
      // arbitrary local files, query strings or encoded path separators.
      const sibling = !print && /^[a-z0-9][a-z0-9_-]*\.html(?:#[a-z0-9_-]+)?$/i.test(node.url);
      if (!sibling && (!/^(?:https?:\/\/|mailto:|tel:|#)/i.test(node.url) || /[\u0000-\u0020]/.test(node.url))) {
        throw new Error(at + 'Use a fragment or an external link' + (print ? '' : ' or a sibling HTML page') + ': ' + node.url);
      }
      if (node.url.startsWith('#')) links.add(decodeURIComponent(node.url.slice(1)));
    } else if (node.type === 'imageReference') {
      throw new Error(at + 'Use an inline local image.');
    } else if (node.type === 'image') {
      const url = await assets(node.url).catch((error) => {
        throw new Error(at + error.message);
      });
      if (!print) {
        const index = await artwork.register(node.url);
        if (index !== undefined) {
          node.data ??= {};
          node.data.hProperties = { ...node.data.hProperties, dataArtwork: index };
        }
      }
      node.url = url;
      if (print) {
        const text = '![' + (node.alt ?? '').replace(/([\\[\]])/g, '\\$1') + '](' + url + ')';
        replace.push({ start: node.position!.start.offset!, end: node.position!.end.offset!, text });
      }
    } else if (node.type === 'code' && ['mermaid', 'mindmap'].includes(node.lang ?? '')) {
      throw new Error(at + 'Standalone documents do not yet include diagram rendering.');
    }
    if ('children' in node) for (const child of node.children) await inspect(child);
  }
  await inspect(root);
  const firstTitle = root.children.find((node) => node.type === 'heading' && node.depth === 1);
  const name =
    title ||
    (firstTitle
      ? source
          .slice(firstTitle.position!.start.offset, firstTitle.position!.end.offset)
          .split('\n')[0]!
          .replace(/^#\s+/, '')
          .trim()
      : '') ||
    path.parse(file).name;
  if (print) {
    let cursor = 0;
    const chunks = [];
    for (const { start, end, text } of replace) {
      chunks.push(source.slice(cursor, start), text);
      cursor = end;
    }
    chunks.push(source.slice(cursor));
    return { name, body: chunks.join('') };
  }
  type SectionTag = Extract<RootContent, { type: 'mdxJsxFlowElement' }>;
  const bridge = unified()
    .use(remarkRehype, {
      handlers: {
        mdxJsxFlowElement: (state, node: SectionTag) => ({
          type: 'element',
          tagName: node.name!,
          properties: Object.fromEntries(
            node.attributes.map((attr) => (attr.type === 'mdxJsxAttribute' ? [attr.name, attr.value] : [])),
          ),
          children: state.all(node),
        }),
        mdxJsxTextElement: () => {
          throw new Error('Section tags must be on their own lines.');
        },
      },
    })
    .use(options.rehypePlugins);
  const tree = (await bridge.run(root)) as HtmlRoot;
  function anchors(node: HtmlRoot | HtmlRoot['children'][number]) {
    if (node.type === 'element' && typeof node.properties.id === 'string') links.delete(node.properties.id);
    if ('children' in node) node.children.forEach(anchors);
  }
  artwork.apply(tree);
  anchors(tree);
  if (links.size) throw new Error('Missing fragment #' + [...links][0]);
  return { name, tree, presentation };
}
