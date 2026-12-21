// Published acceptance runs the current harness inside an immutable tagged checkout.
// Resolve the whole layout from one marker so files never mix across layouts.
import { existsSync } from 'node:fs';
import path from 'node:path';

export function releaseLayout(root = process.cwd()) {
  const current = existsSync(path.join(root, 'engine/scripts/package-native.mjs'));
  return current
    ? { scripts: 'engine/scripts', templates: 'cli/templates', results: 'engine/test-results' }
    : { scripts: 'scripts', templates: 'templates', results: 'test-results' };
}
