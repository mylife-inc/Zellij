import {checkFontPdf} from '../check-font-pdf.mjs';
import {writeFontBook} from '../fixtures/book-fonts.mjs';
import {checkCslPdf} from '../check-csl-pdf.mjs';
import {writeCslBook} from '../fixtures/csl.mjs';
import { useBibTeX } from '../fixtures/bibtex.mjs';
// Repository-owned manuscripts only. Output is evidence, never a CLI release.
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, rmSync, writeFileSync, readFileSync, mkdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { compile } from './probe.mjs';
import { compileProcess } from './process.mjs';
import { writeLanguageBook } from '../fixtures/book-languages.mjs';
import { printStyles, withPrintStyle } from '../fixtures/print-styles.mjs';
import { compare } from './compare.mjs';
import { writeLongBook } from '../fixtures/long-book.mjs';
import { recipe } from './format.mjs';
import { sha256 } from './bundle.mjs';
import { loadFontMetadata } from './fonts.mjs';

const bundle = process.env.ZEL_PDF_PROBE_BUNDLE;
if (!bundle) throw new Error('Set ZEL_PDF_PROBE_BUNDLE');
const format = process.env.ZEL_PDF_REBUILT_FORMAT ? new Uint8Array(readFileSync(process.env.ZEL_PDF_REBUILT_FORMAT)) : undefined;
if (format && (format.length !== recipe.output.bytes || sha256(format) !== recipe.output.sha256)) {
  throw new Error('Rebuilt format does not match the reviewed recipe output');
}
const metadata = process.env.ZEL_PDF_FONT_METADATA ? loadFontMetadata(process.env.ZEL_PDF_FONT_METADATA) : undefined;
const extension = process.platform === 'win32' ? '.exe' : '';
const exporter = path.resolve(`cli/target/debug/examples/pdf_probe_inputs${extension}`);
const zel = path.resolve(`cli/target/debug/zel${extension}`);
const rustRunner = path.resolve(`cli/target/debug/examples/pdf_process${extension}`);
const root = mkdtempSync(path.join(tmpdir(), 'zel-pdf-wasm-'));
const artifacts = path.resolve(process.env.ZEL_PDF_PROBE_OUTPUT || 'engine/test-results/pdf-wasm');
mkdirSync(artifacts, { recursive: true });
const results = [];
async function check(name, manuscript) {
  const input = path.join(root, name + '-input');
  execFileSync(exporter, [manuscript, input], { stdio: 'pipe', timeout: 60_000 });
  // Keep optional legacy in-memory substitutions for maintainer comparisons.
  // The default and compact-package manuscript matrix use a separate process.
  const output = path.join(artifacts, name);
  let result;
  if (!format && !metadata && process.env.ZEL_PDF_RUST_SUPERVISOR === '1') {
    execFileSync(rustRunner, [process.execPath, path.resolve('engine/scripts/pdf-wasm/process.mjs'), path.resolve(bundle), input, output], { stdio: 'pipe', timeout: 610_000 });
    result = JSON.parse(readFileSync(path.join(output, 'probe.json')));
    if (result.execution?.kind !== 'rust-process') throw new Error('Expected actual Rust supervision');
  } else {
    const run = format || metadata ? compile : compileProcess;
    result = await run(bundle, input, output, { format, metadata });
  }
  if (process.env.ZEL_PDF_PROBE_BASELINE === '1') {
    const baseline = path.join(artifacts, name + '-native');
    // Keep the independent comparison on the container compiler even when the
    // CLI defaults (or the calling environment) select the cached Wasm backend.
    execFileSync(zel, ['pdf', manuscript, '--pdf-backend', 'container', '--out', baseline], { stdio: 'pipe', timeout: 600_000, env: name.startsWith('font-') ? {...process.env,ZELLIJ_HOME:path.join(root,'font-home')} : process.env });
    result.comparison = compare(path.join(baseline, 'book.pdf'), path.join(artifacts, name, 'book.pdf'));
    if (name === 'link-layout') {
      const annotations = execFileSync('pdfinfo', ['-url', path.join(output, 'book.pdf')], { encoding: 'utf8', timeout: 30_000 });
      const urls = annotations.split('\n').filter(line => /\sAnnotation\s/.test(line))
        .map(line => line.trim().split(/\s+/).slice(2).join(' '));
      assert.deepEqual([...new Set(urls)].sort(), [
        'https://example.test/a_b?q=one&next=two#section',
        'https://example.test/a%20b?q=one%26two',
        'mailto:reader@example.test',
        'https://example.test/reference/long_path_with_underscores_and-a-hyphen?q=first&next=second',
      ].sort());
      result.linkDestinationsVerified = true;
    }
  }
  if(name.startsWith('font-') && process.env.ZEL_PDF_PROBE_BASELINE === '1') result.fonts=checkFontPdf(path.join(output,'book.pdf'),name.slice(5),output);
  if(name.startsWith('csl-') && process.env.ZEL_PDF_PROBE_BASELINE === '1') checkCslPdf(path.join(output,'book.pdf'),name.slice(4),output);
  results.push({ name, ...result });
  writeFileSync(path.join(artifacts, 'acceptance.json'), JSON.stringify({
    experimental: true, platform: process.platform, arch: process.arch, node: process.version, results,
  }, null, 2) + '\n');
  console.log(`${name}: three offline passes, verified PDF/log`);
}
try {
  for (const name of ['pdf-book', 'equations', 'statements', 'bibliography', 'terms']) {
    const manuscript = path.join(root, name);
    cpSync(`engine/scripts/fixtures/${name}`, manuscript, { recursive: true });
    await check(name, manuscript);
  }
  assert(process.env.ZELLIJ_FONT_TEST_ROOT,'Prepare original book fonts before the PDF matrix');
  cpSync(process.env.ZELLIJ_FONT_TEST_ROOT,path.join(root,'font-home/cache/fonts/zellij-fonts-v1'),{recursive:true});
  for(const family of ['source-serif','cormorant','plex-sans','plex-mono']) {
    const manuscript=path.join(root,`font-${family}`);writeFontBook(manuscript,{body:family,heading:family,code:family});await check(`font-${family}`,manuscript);
  }
  for(const kind of ['author-date','note','numeric']) {const manuscript=path.join(root,`csl-${kind}`);writeCslBook(manuscript,kind);await check(`csl-${kind}`,manuscript);}
  // A readable PDF is insufficient if the selected face dropped CSL formatting.
  const unsupported=path.join(root,'csl-unsupported-shape');writeCslBook(unsupported);
  const unsupportedConfig=path.join(unsupported,'zel.yaml');
  writeFileSync(unsupportedConfig,readFileSync(unsupportedConfig,'utf8').replace('body-font: libertinus','body-font: serif'));
  await assert.rejects(check('csl-unsupported-shape',unsupported),/font shape.*unavailable/i);
  assert(!existsSync(path.join(artifacts,'csl-unsupported-shape')),'An unsupported font shape must not publish a partial PDF');
  console.log('CSL unsupported font shape rejected before publication');
  writeFileSync(unsupportedConfig,readFileSync(unsupportedConfig,'utf8').replace('body-font: serif','body-font: libertinus'));
  const lightStyle=path.join(unsupported,'content/style.csl');
  writeFileSync(lightStyle,readFileSync(lightStyle,'utf8').replace('font-style="italic"','font-style="italic" font-weight="light"').replace(' font-variant="small-caps"',''));
  await assert.rejects(check('csl-unsupported-light',unsupported),/font shape.*unavailable/i);
  assert(!existsSync(path.join(artifacts,'csl-unsupported-light')),'Light weight must not silently become regular');
  console.log('CSL unsupported light face rejected before publication');


  const bibtex = path.join(root, 'bibtex');
  cpSync('engine/scripts/fixtures/bibliography', bibtex, { recursive: true });
  useBibTeX(bibtex);
  await check('bibtex', bibtex);
  const links = path.join(root, 'link-layout');
  mkdirSync(path.join(links, 'content'), { recursive: true });
  writeFileSync(path.join(links, 'zel.yaml'), JSON.stringify({ version: 1, renderer: 'portable',
    book: { version: 1, title: 'An atlas of links', authors: ['Mira Vale'],
      chapters: [{ id: 'links', source: 'links.md' }] } }, null, 2));
  writeFileSync(path.join(links, 'content/links.md'), `# Links, paths and query strings

[A query with underscores and an anchor](https://example.test/a_b?q=one&next=two#section).

[A percent-encoded path](https://example.test/a%20b?q=one%26two).

[An email address](mailto:reader@example.test).

[https://example.test/reference/long_path_with_underscores_and-a-hyphen?q=first&next=second](https://example.test/reference/long_path_with_underscores_and-a-hyphen?q=first&next=second).

[**https://example.test/reference/long_path_with_underscores_and-a-hyphen?q=first&next=second**](https://example.test/reference/long_path_with_underscores_and-a-hyphen?q=first&next=second).

[\`https://example.test/reference/long_path_with_underscores_and-a-hyphen?q=first&next=second\`](https://example.test/reference/long_path_with_underscores_and-a-hyphen?q=first&next=second).

The local path is \`C:\\Documents\\My_Book\\chapter.md\`.

[Return to this chapter](#links-paths-and-query-strings).
`);
  await check('link-layout', links);
  for (const [size, paper] of [[10, 'a4'], [12, 'letter']]) {
    const name = `book-${size}pt-${paper}`;
    const manuscript = path.join(root, name);
    cpSync('engine/scripts/fixtures/pdf-book', manuscript, { recursive: true });
    const config = path.join(manuscript, 'zel.yaml');
    writeFileSync(config, readFileSync(config, 'utf8') + `\npdf: {enabled: true, font-size: ${size}, paper: ${paper}}\n`);
    await check(name, manuscript);
  }
  for (const edition of ['technical', 'study']) {
    const manuscript = path.join(root, 'book-' + edition);
    execFileSync(zel, ['create', manuscript, '-t', 'book-' + edition, '--offline'], { stdio: 'pipe', timeout: 60_000 });
    await check('book-' + edition, manuscript);
    const config = path.join(manuscript, 'zel.yaml');
    writeFileSync(config, withPrintStyle(readFileSync(config, 'utf8'), printStyles[edition]));
    await check('book-' + edition + '-custom', manuscript);
  }
  for (const [language, edition] of [['ar', 'classic'], ['ar', 'technical'], ['ar', 'study'], ['fr', 'study'], ['de', 'classic'], ['es', 'classic']]) {
    const name = language + '-' + edition;
    const manuscript = path.join(root, name);
    writeLanguageBook(manuscript, language, edition);
    await check(name, manuscript);
  }
  const defaultFonts = path.join(root, 'ar-default-fonts');
  const config = writeLanguageBook(defaultFonts, 'ar', 'classic');
  delete config.pdf.style;
  writeFileSync(path.join(defaultFonts, 'zel.yaml'), JSON.stringify(config, null, 2));
  await check('ar-default-fonts', defaultFonts);
  const longBook = path.join(root, 'long-book');
  writeLongBook(longBook);
  await check('long-book', longBook);
} finally { rmSync(root, { recursive: true, force: true }); }
