import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import path from 'node:path';
export function checkCslPdf(pdf,kind,captures) {
  const buildLog=path.join(path.dirname(pdf),'build.log');
  const log=readFileSync(existsSync(buildLog)?buildLog:path.join(path.dirname(pdf),'book.log'),'utf8');
  assert(!log.includes('Some font shapes were not available') && !log.includes('LaTeX Font Warning: Font shape'),'CSL formatting must not silently substitute font shapes');
  execFileSync('qpdf',['--check',pdf]);
  const text=execFileSync('pdftotext',['-layout',pdf,'-'],{encoding:'utf8'});
  const words=text.replace(/\s+/g,' ');
  for(const s of ['Citation tests','A careful argument','Eve Editor','Bibliography'])assert(words.includes(s),`Missing ${s}: ${words}`);
  if(kind==='note')assert(words.includes('Ibid.'));
  if(kind==='author-date')assert(words.includes('Alpha, 2024, pp. 42–44'));
  assert(!words.includes('??'));assert(!words.includes('zellij-resolved-csl:'));
  const fonts=execFileSync('pdffonts',[pdf],{encoding:'utf8'});
  assert.match(fonts,/LibertinusSerif/,'The selected font with real small capitals must be embedded');
  for(const line of fonts.trim().split('\n').slice(2))assert.match(line,/\byes\s+yes\s+yes\b/);
  const info=execFileSync('pdfinfo',[pdf],{encoding:'utf8'});
  writeFileSync(path.join(captures,'text.txt'),text);writeFileSync(path.join(captures,'fonts.txt'),fonts);writeFileSync(path.join(captures,'pdfinfo.txt'),info);
  const pages=Number(info.match(/Pages:\s+(\d+)/)[1]);
  execFileSync('pdftoppm',['-f',String(pages),'-singlefile','-scale-to','1300','-png',pdf,path.join(captures,'bibliography')]);
}
