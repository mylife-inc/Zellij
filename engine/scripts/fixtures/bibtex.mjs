// Use the BibTeX counterpart of the synthetic four-reference catalog.
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
export function useBibTeX(manuscript) {
  const config = path.join(manuscript, 'zel.yaml');
  const before = readFileSync(config, 'utf8');
  if (!before.includes('source: references.json')) throw new Error('Expected the synthetic JSON bibliography');
  copyFileSync(new URL('./bibliography/content/references.bib', import.meta.url), path.join(manuscript, 'content/references.bib'));
  writeFileSync(config, before.replace('source: references.json', 'source: references.bib'));
}
