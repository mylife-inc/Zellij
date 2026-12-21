import type { ZodError } from 'zod';

/**
 * Every build-time failure in Zellij surfaces as one of these. Content authors
 * see the file, the path inside it, and what was expected — never a stack trace
 * from deep inside a parser (spec §3).
 */
export class ZellijContentError extends Error {
  override readonly name = 'ZellijContentError';

  constructor(
    message: string,
    readonly file?: string,
  ) {
    super(message);
  }
}

/** Renders a zod issue path as dotted/bracketed notation: `sections[2].cta[0].href`. */
function formatPath(path: ReadonlyArray<PropertyKey>): string {
  if (path.length === 0) return '(root)';
  return path.reduce<string>((acc, segment) => {
    if (typeof segment === 'number') return `${acc}[${segment}]`;
    return acc === '' ? String(segment) : `${acc}.${String(segment)}`;
  }, '');
}

export type SourceLocation = (path: ReadonlyArray<PropertyKey>) => string | undefined;

/**
 * Turns a ZodError into a human-readable, multi-line build error naming the
 * file, the path, and the expectation for each issue.
 */
export function formatZodError(file: string, error: ZodError, locate?: SourceLocation): ZellijContentError {
  // A list or a wrapper object, a name or a reference object. When only
  // one union branch matched the outer shape, its nested problems point at
  // real authored fields. Ambiguous choices retain the union's own error.
  type Issue = (typeof error.issues)[number];
  function details(issue: Issue): Issue[] {
    if (issue.code !== 'invalid_union') return [issue];
    const nested = issue.errors.filter(branch => branch.some(child => child.path.length > 0));
    if (nested.length !== 1) return [issue];
    return nested[0]!.flatMap(child => details({ ...child, path: [...issue.path, ...child.path] }));
  }
  const issues = error.issues.flatMap(details).map((issue) => {
    const where = formatPath(issue.path);
    const keys = issue.code === 'unrecognized_keys' && issue.keys.length === 1
      ? [...issue.path, issue.keys[0]!] : issue.path;
    const at = locate?.(keys);
    return `  · ${at ? at + ': ' : ''}${where}: ${issue.message}`;
  });

  const header =
    issues.length === 1
      ? `Invalid content in ${file}:`
      : `Invalid content in ${file} (${issues.length} problems):`;

  return new ZellijContentError(`${header}\n${issues.join('\n')}`, file);
}

/**
 * Aggregates many errors into a single failure so authors fix everything in one
 * pass instead of rebuilding once per mistake (spec §13.3).
 */
export function aggregateErrors(
  headline: string,
  errors: readonly ZellijContentError[],
): ZellijContentError {
  const body = errors.map((e) => e.message).join('\n\n');
  return new ZellijContentError(`${headline}\n\n${body}`);
}
