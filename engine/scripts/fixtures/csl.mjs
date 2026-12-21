import { mkdirSync, copyFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const fixtures=fileURLToPath(new URL('csl/',import.meta.url));
export function writeCslBook(root,kind='author-date') {
  if(!['author-date','note','numeric'].includes(kind)) throw new Error('Unknown synthetic CSL fixture');
  mkdirSync(path.join(root,'content/chapters'),{recursive:true});
  writeFileSync(path.join(root,'zel.yaml'),`version: 1
renderer: portable
book:
  version: 1
  title: Citation tests
  authors: [Zellij]
  chapters:
    - {id: one, source: chapters/one.md}
    - {id: two, source: two.md}
  bibliography:
    source: references.json
    style: style.csl
    include-uncited: true
pdf:
  style:
    body-font: libertinus
`);
  copyFileSync(path.join(fixtures,kind+'.csl'),path.join(root,'content/style.csl'));
  copyFileSync(path.join(fixtures,'references.json'),path.join(root,'content/references.json'));
  writeFileSync(path.join(root,'content/chapters/one.md'),kind==='note'
    ? '# One\n\n[^early]: Authored [@z].\n\nFirst [@a]. Again [@a]. Note[^early]. Another [@a].\n'
    : '# One\n\nA sorted cluster [@z; @a, pp. 42–44].\n');
  writeFileSync(path.join(root,'content/two.md'),'# Two\n\nAgain [@a].\n');
}
