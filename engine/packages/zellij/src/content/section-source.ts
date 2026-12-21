import { unified, type PluggableList } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkMdx from 'remark-mdx';
import type { Root, RootContent } from 'mdast';
import { ZellijContentError } from '../errors';
import type { LineLocation } from './source-origin';
import { assetUrl } from './paths';

export interface SourceLine {
  text: string;
  literal: boolean;
  heading?: number;
  fail: (message: string) => never;
}

// Retain raw offsets. For example the MDX reader can see a fence or a
// multi-line attribute that is invisible to a line-oriented directive parser.
function boundaries(source: string, plugins: PluggableList) {
  const root = unified().use(remarkParse).use(remarkMdx).use(remarkGfm).use(plugins).parse(source);
  const protectedText = new Uint8Array(source.length);
  const headings = new Map<number, number>();
  const imageStarts = new Set<number>();
  const imported = new Set<string>();
  for (const node of root.children) {
    if (node.type !== 'mdxjsEsm') continue;
    for (const stmt of node.data?.estree?.body ?? []) {
      if (stmt.type === 'ImportDeclaration') {
        for (const specifier of stmt.specifiers) imported.add(specifier.local.name);
      }
    }
  }
  function visit(node: Root | RootContent) {
    const start = node.position?.start.offset;
    const end = node.position?.end.offset;
    if (start !== undefined && end !== undefined) {
      if (node.type === 'image') imageStarts.add(start);
      if (node.type === 'heading' && source[start] === '#') headings.set(node.position!.start.line, node.depth);
      if (node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement') {
        if (node.name && imported.has(node.name)) {
          protectedText.fill(1, start, end);
          return;
        }
        for (const attr of node.attributes) {
          if (attr.position) protectedText.fill(1, attr.position.start.offset, attr.position.end.offset);
        }
      }
      if (['code', 'inlineCode', 'math', 'inlineMath', 'mdxjsEsm', 'mdxFlowExpression', 'mdxTextExpression',
        'definition', 'image', 'linkReference', 'imageReference', 'html'].includes(node.type) ||
        // Leave the auto-detected URL in [label :: https://…] available.
        (node.type === 'link' && source[start] === '[')) {
        protectedText.fill(1, start, end);
        return;
      }
    }
    if ('children' in node) node.children.forEach(visit);
  }
  visit(root);
  return { protectedText, headings, imageStarts };
}

function escaped(text: string, index: number) {
  let count = 0;
  while (index > 0 && text[--index] === '\\') count++;
  return count % 2 === 1;
}

/** Emit ordinary Markdown links. The MDX reader, deep check, search and
 * offline URL rewriting then see the same destinations and labels. */
export function sectionLines(source: string, file: string, offset: number, plugins: PluggableList, locate?: LineLocation): SourceLine[] {
  const { protectedText, headings, imageStarts } = boundaries(source, plugins);
  let cursor = 0;
  return source.split('\n').map((raw, i) => {
    const start = cursor;
    cursor += raw.length + 1;
    const error = (message: string, column: number): never => {
      const at = locate ? locate(i + 1, column) : file + ':' + (offset + i + 1) + ':' + column;
      throw new ZellijContentError((at ?? file) + ': ' + message, file);
    };
    const text = raw.replace(/\r$/, '').replace(
      /(!?)\[([^\[\]\r\n]+?)[ \t]::[ \t]+([^\s\[\]]+)\](?![(\[])/g,
      (whole: string, image: string, label: string, href: string, pos: number) => {
        if (escaped(raw, pos) || escaped(raw, pos + whole.length - 1) ||
          protectedText.subarray(start + pos, start + pos + whole.length).includes(1)) return whole;
        if (!label.trim() || /[<>{}\\]/.test(label)) return whole;
        // Do not let an entity, escape, or delimiter change the scheme or
        // terminate the link after the source is reparsed as Markdown.
        if (/[\u0000-\u0020<>{}\\]|&(?:#\w+|[a-z]+);/i.test(href) ||
          (/^[^/?#]*:/.test(href) && !/^(?:https?:\/\/|mailto:|tel:)/i.test(href))) {
          return error('Unsupported shorthand link destination.', pos + 1);
        }
        if (image && /^(?:\.\/)?assets\//.test(href)) href = assetUrl(href);
        return image + '[' + label.trim() + '](' + href.replace(/\(/g, '%28').replace(/\)/g, '%29') + ')';
      },
    );
    return {
      text, heading: headings.get(i + 1), literal: Boolean(protectedText[start]) && !imageStarts.has(start),
      fail: (message: string) => error(message, 1),
    };
  });
}
