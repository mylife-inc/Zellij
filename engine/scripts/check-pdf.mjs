import {writeCslBook} from './fixtures/csl.mjs';
import {checkCslPdf} from './check-csl-pdf.mjs';
import { useBibTeX } from './fixtures/bibtex.mjs';
// This suite deliberately exercises the optional container compiler.
process.env.ZEL_PDF_BACKEND = 'container';
// Real toolchain acceptance runs only on hosted native Linux runners.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync, spawn } from 'node:child_process';
import { mkdtempSync, cpSync, readFileSync, writeFileSync, mkdirSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { printStyles, withPrintStyle } from './fixtures/print-styles.mjs';
const binary=path.resolve(process.argv[2] || 'cli/target/debug/zel');
const root=mkdtempSync(path.join(tmpdir(),'zel-pdf-'));
const site=path.join(root,'book');
const artifacts=path.resolve('engine/test-results/pdf'); mkdirSync(artifacts,{recursive:true});
const run=(args)=>execFileSync(binary,args,{encoding:'utf8',stdio:['ignore','pipe','pipe']});
const waitFor = async (condition, label) => {
  const end=Date.now()+180_000;
  while(!await condition()) { assert(Date.now()<end,`Timed out: ${label}`); await new Promise(r=>setTimeout(r,200)); }
};
try {
  for (const edition of ['technical','study']) {
    const manuscript=path.join(root,edition);
    run(['create',manuscript,'-t',`book-${edition}`,'--offline']);
    run(['build',manuscript,'--pdf']);
    const printed=path.join(manuscript,'site/_zellij/pdf'), pdf=path.join(printed,'book.pdf');
    const record=JSON.parse(readFileSync(path.join(manuscript,'site/_zellij/book.json')));
    const receipt=JSON.parse(readFileSync(path.join(printed,'pdf.json')));
    assert.equal(receipt.template,`${edition}-v1`);
    assert.equal(receipt.revision,record.revision);
    assert.equal(receipt.pdf_sha256,createHash('sha256').update(readFileSync(pdf)).digest('hex'));
    execFileSync('qpdf',['--check',pdf]);
    const text=execFileSync('pdftotext',['-layout',pdf,'-'],{encoding:'utf8'});
    const words=text.replace(/\s+/g,' ');
    for(const required of [record.manifest.title,'Contents','Chapter 1','Chapter 2','Appendix A','Bibliography','Glossary','Index',edition==='technical'?'Theorem 1.1':'Remark 1.1']) assert(words.includes(required),`${edition}: ${required}\n${text}`);
    assert(!words.includes('??'),'All cross references resolve');
    const info=execFileSync('pdfinfo',[pdf],{encoding:'utf8'});
    const capture=path.join(artifacts,edition);cpSync(printed,capture,{recursive:true});
    writeFileSync(path.join(capture,'text.txt'),text);writeFileSync(path.join(capture,'pdfinfo.txt'),info);
    writeFileSync(path.join(capture,'fonts.txt'),execFileSync('pdffonts',[pdf],{encoding:'utf8'}));
    for(let n=1;n<=Number(info.match(/Pages:\s+(\d+)/)[1]);n++) execFileSync('pdftoppm',['-f',String(n),'-singlefile','-scale-to','1300','-png',pdf,path.join(capture,`page-${n}`)]);
  }
  for (const edition of ['technical','study']) {
    const manuscript=path.join(root,edition), style=printStyles[edition];
    const configFile=path.join(manuscript,'zel.yaml');
    writeFileSync(configFile,withPrintStyle(readFileSync(configFile,'utf8'),style));
    const previous=JSON.parse(readFileSync(path.join(manuscript,'site/_zellij/book.json')));
    run(['build',manuscript,'--pdf']);
    const printed=path.join(manuscript,'site/_zellij/pdf'), pdf=path.join(printed,'book.pdf');
    const receipt=JSON.parse(readFileSync(path.join(printed,'pdf.json')));
    assert.equal(receipt.revision,previous.revision,'Print-only design keeps the manuscript revision');
    assert.deepEqual(receipt.settings.style,style);
    assert.equal(receipt.pdf_sha256,createHash('sha256').update(readFileSync(pdf)).digest('hex'));
    execFileSync('qpdf',['--check',pdf]);
    const text=execFileSync('pdftotext',['-layout',pdf,'-'],{encoding:'utf8'});
    for(const word of [previous.manifest.title,'Contents','Chapter 1','Chapter 2','Bibliography','Glossary','Index']) assert(text.replace(/\s+/g,' ').includes(word),word);
    assert(!text.includes('??'));
    const fonts=execFileSync('pdffonts',[pdf],{encoding:'utf8'});
    for(const line of fonts.trim().split('\n').slice(2)) assert.match(line,/\byes\s+yes\s+yes\b/,'Print fonts must be embedded, subset and Unicode mapped');
    assert.match(fonts,/LMSans/);assert.match(fonts,/LMRoman/);
    const info=execFileSync('pdfinfo',[pdf],{encoding:'utf8'});
    const capture=path.join(artifacts,edition+'-custom');cpSync(printed,capture,{recursive:true});
    writeFileSync(path.join(capture,'text.txt'),text);writeFileSync(path.join(capture,'pdfinfo.txt'),info);writeFileSync(path.join(capture,'fonts.txt'),fonts);
    for(let n=1;n<=Number(info.match(/Pages:\s+(\d+)/)[1]);n++) execFileSync('pdftoppm',['-f',String(n),'-singlefile','-scale-to','1300','-png',pdf,path.join(capture,`page-${n}`)]);
  }
  for(const kind of ['author-date','note','numeric']) {
    const source=path.join(root,`csl-${kind}`);writeCslBook(source,kind);run(['build',source,'--pdf']);
    const printed=path.join(source,'site/_zellij/pdf'),capture=path.join(artifacts,`csl-${kind}`);
    cpSync(printed,capture,{recursive:true});checkCslPdf(path.join(capture,'book.pdf'),kind,capture);
    if(kind==='author-date') {
      const configFile=path.join(source,'zel.yaml'), config=readFileSync(configFile,'utf8');
      const files=['index.html','_zellij/pdf/book.pdf','_zellij/pdf/pdf.json'];
      const before=files.map(file=>readFileSync(path.join(source,'site',file)));
      writeFileSync(configFile,config.replace('body-font: libertinus','body-font: serif'));
      const failed=spawnSync(binary,['build',source,'--pdf'],{encoding:'utf8'});
      assert.notEqual(failed.status,0);assert.match(failed.stderr,/font shape.*unavailable/);
      files.forEach((file,i)=>assert.deepEqual(readFileSync(path.join(source,'site',file)),before[i]));
      writeFileSync(configFile,config);
    }
  }
  const equations = path.join(root,'equations');
  cpSync('engine/scripts/fixtures/equations',equations,{recursive:true});
  run(['build',equations,'--pdf']);
  const equationPrint=path.join(equations,'site/_zellij/pdf');
  const equationPdf=path.join(equationPrint,'book.pdf');
  const equationBook=JSON.parse(readFileSync(path.join(equations,'site/_zellij/book.json')));
  assert.equal(JSON.parse(readFileSync(path.join(equationPrint,'pdf.json'))).revision,equationBook.revision);
  assert.deepEqual(equationBook.equations.map(e=>e.number),['F1.1','1.1','1.2','2.1','A.1']);
  const equationText=execFileSync('pdftotext',['-layout',equationPdf,'-'],{encoding:'utf8'});
  for (const number of ['F1.1','1.1','1.2','2.1','A.1']) assert(equationText.includes(`(${number})`),equationText);
  assert.match(equationText,/Equation\s+2\.1/);
  execFileSync('qpdf',['--check',equationPdf]);
  const equationObjects=JSON.stringify(JSON.parse(execFileSync('qpdf',['--json',equationPdf],{encoding:'utf8',maxBuffer:8*1024*1024})));
  for (const equation of equationBook.equations) {
    const target=Buffer.from(equation.anchor).toString('hex');
    assert(equationObjects.includes(target),`Missing PDF equation destination ${equation.id}`);
  }
  const equationCapture=path.join(artifacts,'equations');
  cpSync(equationPrint,equationCapture,{recursive:true});
  writeFileSync(path.join(equationCapture,'text.txt'),equationText);
  const equationInfo=execFileSync('pdfinfo',[equationPdf],{encoding:'utf8'});
  writeFileSync(path.join(equationCapture,'pdfinfo.txt'),equationInfo);
  for(let n=1;n<=Number(equationInfo.match(/Pages:\s+(\d+)/)[1]);n++) execFileSync('pdftoppm',['-f',String(n),'-singlefile','-scale-to','1300','-png',equationPdf,path.join(equationCapture,`page-${n}`)]);
  const statements = path.join(root,'statements');
  cpSync('engine/scripts/fixtures/statements',statements,{recursive:true});
  run(['build',statements,'--pdf']);
  const statementPrint=path.join(statements,'site/_zellij/pdf');
  const statementPdf=path.join(statementPrint,'book.pdf');
  const statementBook=JSON.parse(readFileSync(path.join(statements,'site/_zellij/book.json')));
  const statementReceipt=JSON.parse(readFileSync(path.join(statementPrint,'pdf.json')));
  assert.equal(statementReceipt.revision,statementBook.revision);
  assert.equal(statementReceipt.pdf_sha256,createHash('sha256').update(readFileSync(statementPdf)).digest('hex'));
  assert.deepEqual(statementBook.statements.map(s=>s.number??null),['T.1','F1.1','1.1','1.2','1.3',null,'1.4','2.1','2.2','A.1']);
  const statementText=execFileSync('pdftotext',['-layout',statementPdf,'-'],{encoding:'utf8'});
  const statementWords=statementText.replace(/\s+/g,' ');
  for(const term of ['Remark T.1','Definition F1.1','Definition 1.1','Lemma 1.2','Theorem 1.3 (Energy & equality)','Proof (Of the energy theorem)','Corollary 1.4','Proposition 2.1','Example 2.2','Remark A.1','Equation 2.1','All quantities are real']) assert(statementWords.includes(term),`${term}\n${statementText}`);
  assert(!statementText.includes('[!THEOREM]'));
  const statementPages=statementText.split('\f');
  assert(statementPages.some(page=>page.includes('Remark T.1')&&!/contents/i.test(page)),'Authored home content starts on its own page');
  assert(statementPages.filter(page=>/contents/i.test(page)).every(page=>!page.includes('Remark T.1')),'Contents pages do not absorb authored home content');
  execFileSync('qpdf',['--check',statementPdf]);
  const statementObjects=JSON.stringify(JSON.parse(execFileSync('qpdf',['--json',statementPdf],{encoding:'utf8',maxBuffer:8*1024*1024})));
  for(const statement of statementBook.statements) assert(statementObjects.includes(Buffer.from(statement.anchor).toString('hex')),`Missing PDF statement destination ${statement.id}`);
  const statementCapture=path.join(artifacts,'statements');
  cpSync(statementPrint,statementCapture,{recursive:true});
  writeFileSync(path.join(statementCapture,'text.txt'),statementText);
  const statementInfo=execFileSync('pdfinfo',[statementPdf],{encoding:'utf8'});
  writeFileSync(path.join(statementCapture,'pdfinfo.txt'),statementInfo);
  writeFileSync(path.join(statementCapture,'fonts.txt'),execFileSync('pdffonts',[statementPdf],{encoding:'utf8'}));
  for(let n=1;n<=Number(statementInfo.match(/Pages:\s+(\d+)/)[1]);n++) execFileSync('pdftoppm',['-f',String(n),'-singlefile','-scale-to','1300','-png',statementPdf,path.join(statementCapture,`page-${n}`)]);
  for (const format of ['bibliography', 'bibtex']) {
    const bibliography=path.join(root,format);
    cpSync('engine/scripts/fixtures/bibliography',bibliography,{recursive:true});
    if(format==='bibtex') useBibTeX(bibliography);
    run(['build',bibliography,'--pdf']);
    const bibPrint=path.join(bibliography,'site/_zellij/pdf');
    const bibPdf=path.join(bibPrint,'book.pdf');
    const bibBook=JSON.parse(readFileSync(path.join(bibliography,'site/_zellij/book.json')));
    assert.equal(bibBook.bibliography.source,format==='bibtex'?'references.bib':'references.json');
    const bibReceipt=JSON.parse(readFileSync(path.join(bibPrint,'pdf.json')));
    assert.equal(bibReceipt.revision,bibBook.revision);
    assert.equal(bibReceipt.pdf_sha256,createHash('sha256').update(readFileSync(bibPdf)).digest('hex'));
    assert.deepEqual(bibBook.bibliography.references.map(r=>r.id),['vale2024','river2021','shebka2026','uncited']);
    const bibText=execFileSync('pdftotext',['-layout',bibPdf,'-'],{encoding:'utf8'});
    const bibWords=bibText.replace(/\s+/g,' ');
    for(const term of ['Bibliography','[1]','[2, pp. 12–14; 1, chapter 2]','Finite sums and careful arguments','Notes on open documentation','Further reading for curious minds','10.1234/example.sum']) assert(bibWords.includes(term),`${term}\n${bibText}`);
    assert(!bibText.includes('[@river2021]'));
    execFileSync('qpdf',['--check',bibPdf]);
    const bibObjects=JSON.stringify(JSON.parse(execFileSync('qpdf',['--json',bibPdf],{encoding:'utf8',maxBuffer:8*1024*1024})));
    for(const r of bibBook.bibliography.references) assert(bibObjects.includes(Buffer.from(r.anchor).toString('hex')),`Missing bibliography target ${r.id}`);
    const bibCapture=path.join(artifacts,format);
    cpSync(bibPrint,bibCapture,{recursive:true});
    writeFileSync(path.join(bibCapture,'text.txt'),bibText);
    const bibInfo=execFileSync('pdfinfo',[bibPdf],{encoding:'utf8'});
    writeFileSync(path.join(bibCapture,'pdfinfo.txt'),bibInfo);
    writeFileSync(path.join(bibCapture,'fonts.txt'),execFileSync('pdffonts',[bibPdf],{encoding:'utf8'}));
    for(let n=1;n<=Number(bibInfo.match(/Pages:\s+(\d+)/)[1]);n++) execFileSync('pdftoppm',['-f',String(n),'-singlefile','-scale-to','1300','-png',bibPdf,path.join(bibCapture,`page-${n}`)]);
  }
  const terms=path.join(root,'terms');
  cpSync('engine/scripts/fixtures/terms',terms,{recursive:true});
  run(['build',terms,'--pdf']);
  const termsPrint=path.join(terms,'site/_zellij/pdf');
  const termsPdf=path.join(termsPrint,'book.pdf');
  const termsBook=JSON.parse(readFileSync(path.join(terms,'site/_zellij/book.json')));
  const termsReceipt=JSON.parse(readFileSync(path.join(termsPrint,'pdf.json')));
  assert.equal(termsReceipt.revision,termsBook.revision);
  assert.equal(termsReceipt.pdf_sha256,createHash('sha256').update(readFileSync(termsPdf)).digest('hex'));
  assert.deepEqual(termsBook.terms.map(c=>c.kind),['glossary','index']);
  const termsText=execFileSync('pdftotext',['-layout',termsPdf,'-'],{encoding:'utf8'});
  const termsWords=termsText.replace(/\s+/g,' ');
  for(const word of ['Glossary','Index','The capacity to do work','Mechanics','See also:','No occurrences.','Pages:']) assert(termsWords.includes(word),`${word}\n${termsText}`);
  assert(!termsText.includes('??'), 'PDF term page references resolve');
  for(const m of termsWords.matchAll(/Pages: ([ivxlcdm\d]+(?:, [ivxlcdm\d]+)*)/g)) {const pages=m[1].split(', ');assert.equal(pages.length,new Set(pages).size,'Repeated mentions on one page are deduplicated');}
  execFileSync('qpdf',['--check',termsPdf]);
  const termsObjects=JSON.stringify(JSON.parse(execFileSync('qpdf',['--json',termsPdf],{encoding:'utf8',maxBuffer:8*1024*1024})));
  for(const c of termsBook.terms) for(const term of c.terms) for(const target of [term,...term.occurrences]) assert(termsObjects.includes(Buffer.from(target.anchor).toString('hex')),`Missing term destination ${target.anchor}`);
  const termsCapture=path.join(artifacts,'terms');cpSync(termsPrint,termsCapture,{recursive:true});
  writeFileSync(path.join(termsCapture,'text.txt'),termsText);
  const termsInfo=execFileSync('pdfinfo',[termsPdf],{encoding:'utf8'});writeFileSync(path.join(termsCapture,'pdfinfo.txt'),termsInfo);
  writeFileSync(path.join(termsCapture,'fonts.txt'),execFileSync('pdffonts',[termsPdf],{encoding:'utf8'}));
  for(let n=1;n<=Number(termsInfo.match(/Pages:\s+(\d+)/)[1]);n++) execFileSync('pdftoppm',['-f',String(n),'-singlefile','-scale-to','1300','-png',termsPdf,path.join(termsCapture,`page-${n}`)]);
  // Exercise the bundled book users actually create, as well as the richer
  // adapter fixture below. Captures/receipts are retained for visual review.
  const starter=path.join(root,'classic');
  run(['create',starter,'-t','book-classic@0.3.0','--offline']);
  run(['pdf',starter,'--check']);
  run(['build',starter,'--pdf']);
  const starterPrint=path.join(starter,'site/_zellij/pdf');
  const starterPdf=path.join(starterPrint,'book.pdf');
  const starterRecord=JSON.parse(readFileSync(path.join(starter,'site/_zellij/book.json')));
  const starterReceipt=JSON.parse(readFileSync(path.join(starterPrint,'pdf.json')));
  assert.equal(starterReceipt.revision,starterRecord.revision);
  assert.equal(starterReceipt.pdf_sha256,createHash('sha256').update(readFileSync(starterPdf)).digest('hex'));
  assert.deepEqual(starterRecord.entries.map(e=>e.id),['title-page','preface','beginning','path','notes']);
  const starterText=execFileSync('pdftotext',['-layout',starterPdf,'-'],{encoding:'utf8'});
  execFileSync('qpdf',['--check',starterPdf]);
  const starterCapture=path.join(artifacts,'starter');
  cpSync(starterPrint,starterCapture,{recursive:true});
  const starterInfo=execFileSync('pdfinfo',[starterPdf],{encoding:'utf8'});
  writeFileSync(path.join(starterCapture,'pdfinfo.txt'),starterInfo);
  writeFileSync(path.join(starterCapture,'fonts.txt'),execFileSync('pdffonts',[starterPdf],{encoding:'utf8'}));
  writeFileSync(path.join(starterCapture,'text.txt'),starterText);
  const starterPages=Number(starterInfo.match(/Pages:\s+(\d+)/)[1]);
  for(let n=1;n<=starterPages;n++) execFileSync('pdftoppm',['-f',String(n),'-singlefile','-scale-to','1300','-png',starterPdf,path.join(starterCapture,`page-${n}`)]);
  assert.match(starterInfo,/Title:\s+A question worth following/);
  const starterWords=starterText.replace(/\s+/g,' ');
  for(const term of ['A question worth following','Your name','Contents','Preface','First steps','The beginning','The path ahead','Notes for the journey']) assert(starterWords.includes(term),`${term}\n${starterText}`);
  cpSync('engine/scripts/fixtures/pdf-book',site,{recursive:true});
  run(['pdf',site,'--check']);
  const config=readFileSync(path.join(site,'zel.yaml'),'utf8');
  writeFileSync(path.join(site,'zel.yaml'),config+'\npdf: {enabled: true}\n');
  run(['build',site]);
  const output=path.join(site,'site'); const printed=path.join(output,'_zellij/pdf');
  const receipt=JSON.parse(readFileSync(path.join(printed,'pdf.json')));
  const book=JSON.parse(readFileSync(path.join(output,'_zellij/book.json')));
  assert.equal(receipt.revision,book.revision);
  assert.equal(receipt.pdf_sha256,createHash('sha256').update(readFileSync(path.join(printed,'book.pdf'))).digest('hex'));
  for(const page of ['index.html','principles.html','practice.html','reference.html']) {
    assert.match(readFileSync(path.join(output,page),'utf8'),/href="_zellij\/pdf\/book.pdf" download/);
  }
  const pdf=path.join(printed,'book.pdf');
  const info=execFileSync('pdfinfo',[pdf],{encoding:'utf8'});
  assert.match(info,/Title:\s+A small atlas of proofs/); assert.match(info,/Author:\s+Mira Vale/);
  const pages=Number(info.match(/Pages:\s+(\d+)/)[1]); assert(pages>=7);
  const text=execFileSync('pdftotext',['-layout',pdf,'-'],{encoding:'utf8'});
  for(const required of ['A small atlas of proofs','Contents','Before the first proof','Foundations','Principles','Practice','Reference','A proof establishes every case','\\end{document}','Direct','Induction']) assert(text.includes(required),`Missing PDF text: ${required}`);
  assert(text.indexOf('Principles',text.indexOf('Contents')+8)<text.lastIndexOf('Practice'));
  assert(text.split('\f').some(page=>page.includes('A short comparison')&&page.includes('Direct')&&page.includes('Induction')),'Table heading and first rows stay together');
  const fonts=execFileSync('pdffonts',[pdf],{encoding:'utf8'}); assert.match(fonts,/yes\s+yes\s+yes/);
  execFileSync('qpdf',['--check',pdf]);
  const object=JSON.parse(execFileSync('qpdf',['--json',pdf],{encoding:'utf8',maxBuffer:8*1024*1024}));
  assert(JSON.stringify(object).includes('/GoTo'),'Internal PDF links/bookmarks survive');
  for(let n=1;n<=pages;n++) execFileSync('pdftoppm',['-f',String(n),'-singlefile','-scale-to','1300','-png',pdf,path.join(artifacts,`page-${n}`)]);
  cpSync(printed,path.join(artifacts,'publication'),{recursive:true});
  writeFileSync(path.join(artifacts,'pdfinfo.txt'),info); writeFileSync(path.join(artifacts,'text.txt'),text); writeFileSync(path.join(artifacts,'fonts.txt'),fonts);
  const first=readFileSync(pdf); const home=readFileSync(path.join(output,'index.html'));
  writeFileSync(path.join(site,'content/practice.md'),'# Practice\n\n`'+'W'.repeat(160)+'`');
  const failed=spawnSync(binary,['build',site,'--pdf'],{encoding:'utf8'});
  assert.notEqual(failed.status,0,'Overfull print content must fail');
  assert.match(failed.stderr,/Overfull/); assert.deepEqual(readFileSync(pdf),first); assert.deepEqual(readFileSync(path.join(output,'index.html')),home);
  cpSync('engine/scripts/fixtures/pdf-book/content/practice.md',path.join(site,'content/practice.md'));
  run(['export','pdf',site]);
  assert.deepEqual(readFileSync(path.join(output,'index.html')),home,'Standalone export leaves website alone');
  assert.equal(JSON.parse(readFileSync(path.join(site,'pdf/pdf.json'))).revision,book.revision);
  run(['build',site,'--no-pdf']);
  assert(!readFileSync(path.join(output,'index.html'),'utf8').includes('Download the complete book'));
  assert(!readdirSync(path.join(output,'_zellij')).includes('pdf'),'Plain rebuild removes old PDF/link together');
  for (const [paper,size,dimensions] of [['a4',12,/595\.\d+ x 841\.\d+/],['letter',10,/612 x 792/]]) {
    writeFileSync(path.join(site,'zel.yaml'),config+`\npdf: {enabled: false, paper: ${paper}, font-size: ${size}}\n`);
    const custom=path.join(root,paper);
    run(['pdf',site,'--out',custom]);
    const customPdf=path.join(custom,'book.pdf');
    const metadata=execFileSync('pdfinfo',[customPdf],{encoding:'utf8'});
    assert.match(metadata,dimensions); execFileSync('qpdf',['--check',customPdf]);
    const settings=JSON.parse(readFileSync(path.join(custom,'pdf.json'))).settings;
    assert.equal(settings.paper,paper); assert.equal(settings['font-size'],size);
    cpSync(custom,path.join(artifacts,paper),{recursive:true});
    writeFileSync(path.join(artifacts,paper,'pdfinfo.txt'),metadata);
    const count=Number(metadata.match(/Pages:\s+(\d+)/)[1]);
    for(let n=1;n<=count;n++) execFileSync('pdftoppm',['-f',String(n),'-singlefile','-scale-to','1300','-png',customPdf,path.join(artifacts,paper,`page-${n}`)]);
  }
  writeFileSync(path.join(site,'zel.yaml'),config+'\npdf: {enabled: true}\n');
  const preview=spawn(binary,['view',site,'--watch','--no-open','--port','0'],{stdio:['ignore','pipe','pipe']});
  let previewLog=''; preview.stdout.on('data',chunk=>previewLog+=chunk); preview.stderr.on('data',chunk=>previewLog+=chunk);
  const closed=new Promise(resolve=>preview.once('close',(code,signal)=>resolve({code,signal})));
  try {
    await waitFor(()=>/Serving at (http:\/\/[^\s]+)/.test(previewLog),'PDF preview startup');
    const origin=previewLog.match(/Serving at (http:\/\/[^\s]+)/)[1].replace(/\/$/,'');
    const get=async p=> {const r=await fetch(origin+p,{signal:AbortSignal.timeout(5000)}); assert.equal(r.status,200,p); return r;};
    const initial=await (await get('/_zellij/book.json')).json();
    assert.equal((await (await get('/_zellij/pdf/pdf.json')).json()).revision,initial.revision);
    assert(Buffer.from(await (await get('/_zellij/pdf/book.pdf')).arrayBuffer()).subarray(0,5).equals(Buffer.from('%PDF-')));
    const manuscript=readFileSync(path.join(site,'content/practice.md'),'utf8');
    writeFileSync(path.join(site,'content/practice.md'),manuscript+'\nA revised closing observation.\n');
    await waitFor(async()=> (await (await get('/_zellij/book.json')).json()).revision!==initial.revision,'PDF watched rebuild');
    const latest=await (await get('/_zellij/book.json')).json();
    assert.equal((await (await get('/_zellij/pdf/pdf.json')).json()).revision,latest.revision);
    assert.match(await (await get('/practice.html')).text(),/A revised closing observation/);
    const beforeStyle=await (await get('/_zellij/pdf/pdf.json')).json();
    writeFileSync(path.join(site,'zel.yaml'),config+'\npdf: {enabled: true, style: '+JSON.stringify(printStyles.technical)+'}\n');
    await waitFor(async()=> (await (await get('/_zellij/pdf/pdf.json')).json()).settings.style?.accent==='#493B72','PDF watched style rebuild');
    const afterStyle=await (await get('/_zellij/pdf/pdf.json')).json();
    assert.equal(afterStyle.revision,beforeStyle.revision);
    assert.notEqual(afterStyle.pdf_sha256,beforeStyle.pdf_sha256);
    assert.deepEqual(afterStyle.settings.style,printStyles.technical);
    writeFileSync(path.join(artifacts,'style-preview.json'),JSON.stringify({revision:afterStyle.revision,before:beforeStyle.pdf_sha256,after:afterStyle.pdf_sha256,style:afterStyle.settings.style},null,2));
    writeFileSync(path.join(artifacts,'preview.json'),JSON.stringify({initial:initial.revision,rebuilt:latest.revision,pdfMatchesWeb:true},null,2));
  } finally {
    preview.kill('SIGINT');
    const status=await Promise.race([closed,new Promise(resolve=>{const timer=setTimeout(()=>resolve(null),30_000);timer.unref();})]);
    if(!status) preview.kill('SIGKILL');
    writeFileSync(path.join(artifacts,'preview.log'),previewLog);
    assert(status && status.code===0,`PDF preview failed to stop: ${JSON.stringify(status)}\n${previewLog}`);
  }
  if(!process.env.CONTAINER_HOST) {
    const tag=`zel-pdf-static-${process.pid}:acceptance`, name=`zel-pdf-static-${process.pid}`;
    const docker=args=>execFileSync('docker',args,{encoding:'utf8',timeout:180_000}).trim();
    try {
      run(['si',site,'--tag',tag]);
      docker(['run','-d','--name',name,'--read-only','--tmpfs','/tmp','-p','127.0.0.1::3000',tag]);
      const container=JSON.parse(docker(['inspect',name]))[0];
      const origin=`http://127.0.0.1:${container.NetworkSettings.Ports['3000/tcp'][0].HostPort}`;
      await waitFor(async()=> {try{return (await fetch(origin+'/index.html')).ok;}catch{return false;}},'PDF static image HTTP');
      const request=async p=>{const r=await fetch(origin+p,{signal:AbortSignal.timeout(5000)});assert.equal(r.status,200,p);return r;};
      const publication=await (await request('/_zellij/book.json')).json();
      const receipt=await (await request('/_zellij/pdf/pdf.json')).json();
      const bytes=Buffer.from(await (await request('/_zellij/pdf/book.pdf')).arrayBuffer());
      assert.deepEqual(receipt.settings.style,printStyles.technical);
      assert.equal(receipt.revision,publication.revision);assert.equal(receipt.pdf_sha256,createHash('sha256').update(bytes).digest('hex'));
      assert.equal(container.Config.User,'nginx');
      const absent=docker(['exec',name,'sh','-c','! command -v lualatex && ! command -v node && ! command -v cargo']); assert.equal(absent,'');
      const image=JSON.parse(docker(['image','inspect',tag]))[0];
      writeFileSync(path.join(artifacts,'static-image.json'),JSON.stringify({architecture:image.Architecture,bytes:image.Size,pdfBytes:bytes.length,revision:publication.revision,user:container.Config.User,latexAbsent:true},null,2));
    } finally { spawnSync('docker',['rm','-f',name]); spawnSync('docker',['image','rm','-f',tag]); }
  }
  console.log('PDF: actual LuaLaTeX, text/order/math, links, fonts, valid PDF, source identity, failed-build preservation and standalone/web-only behavior, configured A4/Letter, authored print styles, live PDF/style preview and configured static-output behavior passed.');
} finally { rmSync(root,{recursive:true,force:true}); }
