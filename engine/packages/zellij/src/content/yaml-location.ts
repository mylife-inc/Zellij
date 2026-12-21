import { isNode, LineCounter, parseDocument } from 'yaml';
import type { SourceLocation } from '../errors';

/** Resolve authored values only, on the error path. Never guess positions for
 * missing keys, normalized tuples or fields supplied by page overrides. */
export function yamlLocation(file: string, raw: string): SourceLocation {
  let locate: SourceLocation | undefined;
  return path => {
    if (!locate) {
      let text = raw.replace(/^\uFEFF/, '');
      let skip = 0;
      if (/\.mdx?$/i.test(file)) {
        const header = /^---[^\r\n]*\r?\n([\s\S]*?)^(?:---|\.\.\.)[\t ]*\r?$/m.exec(text);
        if (!header || header.index !== 0) return;
        text = header[1]!;
        skip = 1;
      }
      const lineCounter = new LineCounter();
      const doc = parseDocument(text, { lineCounter });
      locate = keys => {
        if (doc.errors.length || keys.some(k => typeof k === 'symbol')) return;
        const node = doc.getIn(keys, true);
        if (!isNode(node) || !node.range) return;
        const pos = lineCounter.linePos(node.range[0]);
        if (pos.line > 0) return file + ':' + (pos.line + skip) + ':' + pos.col;
      };
    }
    return locate(path);
  };
}
