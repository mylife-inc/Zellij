import { isScalar, isNode, LineCounter, parseDocument } from 'yaml';
import type { SourceLocation } from '../errors';

// Both key paths and line numbers are relative to the authored value.
// A folded or escaped scalar may have no one-to-one source line, so in
// that case report the start of the value instead of a fictitious offset.
type YamlLocation = (keys: Parameters<SourceLocation>[0], line?: number, column?: number) => string | undefined;
export function yamlLocation(file: string, raw: string): YamlLocation {
  let locate: YamlLocation | undefined;
  return (path, line, column) => {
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
      const literals = new Map<number, { lines: string[]; indent: number }>();
      locate = (keys, row, col = 1) => {
        if (doc.errors.length || keys.some(k => typeof k === 'symbol')) return;
        const node = doc.getIn(keys, true);
        if (!isNode(node) || !node.range) return;
        const pos = lineCounter.linePos(node.range[0]);
        if (row && isScalar(node) && node.type === 'BLOCK_LITERAL') {
          const start = node.range[0];
          let literal = literals.get(start);
          if (!literal) {
            const lines = text.slice(start, node.range[1]).split(/\r?\n/);
            const first = lines.slice(1).find(s => s.trim());
            literal = { lines, indent: first?.search(/\S/) ?? 0 };
            literals.set(start, literal);
          }
          if (literal.lines[row]?.trim()) return file + ':' + (pos.line + skip + row) + ':' + (literal.indent + col);
        }
        if (pos.line > 0) return file + ':' + (pos.line + skip) + ':' + pos.col;
      };
    }
    return locate(path, line, column);
  };
}
