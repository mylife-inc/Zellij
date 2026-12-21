// Independent maintainer checks. Poppler/qpdf are not user prerequisites.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import path from 'node:path';

export function checkFontPdf(pdf, family, captures, {structure = true} = {}) {
  const run = (tool, args) => execFileSync(tool, args, {encoding:'utf8',timeout:60_000});
  if (structure) run('qpdf',['--check',pdf]);
  const directory = path.dirname(pdf);
  const log = readFileSync(path.join(directory,existsSync(path.join(directory,'build.log'))?'build.log':'book.log'),'utf8');
  assert(!/LaTeX Font Warning: Font shape|Some font shapes were not available|Missing character:/.test(log));
  const text = run('pdftotext',['-layout',pdf,'-']);
  const words = text.replace(/\s+/g,' ');
  for (const expected of ['An atlas of type','Ordinary text','strong words','italic words','bold italic words',
    'Éléonore','façade','Größe','corazón','Light type','A section heading','code_example','const answer = 42;']) {
    assert(words.includes(expected),`Missing ${expected}: ${words}`);
  }
  assert(!words.includes('??'));
  const fonts = run('pdffonts',[pdf]);
  for (const line of fonts.trim().split('\n').slice(2)) assert.match(line,/\byes\s+yes\s+yes\b/);
  const prefix = {'source-serif':'SourceSerif4','cormorant':'Cormorant','plex-sans':'IBMPlexSans','plex-mono':'IBMPlexMono'}[family];
  assert(prefix,`Unknown specimen family ${family}`);
  const faces = fonts.split('\n').filter(line=>line.includes(prefix)).map(line=>line.trim().split(/\s+/)[0].split('+').at(-1));
  assert.equal(new Set(faces).size,6,`Expected six distinct original faces: ${fonts}`);
  for (const suffix of ['Bold','Italic','BoldItalic','Light','LightItalic']) {
    const actual = family==='source-serif' ? suffix.replace('Italic','It') : suffix;
    assert(faces.some(name=>name.endsWith('-'+actual)),`Missing ${actual}: ${fonts}`);
  }
  writeFileSync(path.join(captures,'text.txt'),text);
  writeFileSync(path.join(captures,'fonts.txt'),fonts);
  writeFileSync(path.join(captures,'pdfinfo.txt'),run('pdfinfo',[pdf]));
  return {originalFaces:faces,embedded:true,unicode:true,textVerified:true};
}
