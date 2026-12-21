import type { SourceLocation } from '../errors';

export type LineLocation = (line: number, column: number) => string | undefined;
export interface Origin {
  field?: SourceLocation;
  body?: LineLocation;
}

// File diagnostics belong to a particular loaded object, never to a cache
// keyed by name. Keep them out of rendered props, search and portable JSON.
const origins = new WeakMap<object, Origin>();
export function withOrigin<T extends object>(value: T, origin: Origin): T {
  origins.set(value, origin);
  return value;
}
export function originOf(value: unknown) {
  return value && typeof value === 'object' ? origins.get(value) : undefined;
}

// remark reports a point for syntax errors raised before it returns a tree.
export function syntaxLocation(error: unknown, locate?: LineLocation) {
  const { line, column } = (error ?? {}) as { line?: number; column?: number };
  return line && column ? locate?.(line, column) : undefined;
}

export function textLocation(file: string, raw: string, text: string): LineLocation {
  const start = raw.endsWith(text) ? raw.length - text.length : raw.indexOf(text);
  const offset = raw.slice(0, start).split('\n').length - 1;
  return (line, column) => start < 0 ? undefined : file + ':' + (offset + line) + ':' + column;
}

// Headers removed by a guide, and leading whitespace removed by a section,
// change the position of the first visible line.
export function slicedLocation(source: string, body: string, at: LineLocation): LineLocation {
  const start = source.endsWith(body) ? source.length - body.length : source.indexOf(body);
  const prefix = source.slice(0, start).split('\n');
  return (line, col) => at(line + prefix.length - 1, col + (line === 1 ? prefix.at(-1)!.length : 0));
}
