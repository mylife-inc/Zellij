// Synthetic book covering ordinary and light faces without authored HTML/TeX.
import {mkdirSync,writeFileSync} from 'node:fs';
import path from 'node:path';
export function writeFontBook(root,{body='source-serif',heading='cormorant',code='plex-mono',edition='classic',printStyle}={}) {
  mkdirSync(path.join(root,'content'),{recursive:true});
  writeFileSync(path.join(root,'zel.yaml'),JSON.stringify({version:1,renderer:'portable',
    ...(printStyle?{pdf:{style:printStyle}}:{}),book:{version:1,title:'An atlas of type',authors:['Mira Vale'],language:'en',edition,
      typography:{body,heading,code},bibliography:{source:'references.json',style:'style.csl'},chapters:[{id:'first',source:'one.md'}]}},null,2));
  writeFileSync(path.join(root,'content/one.md'),'# Readable ideas\n\nOrdinary text, **strong words**, *italic words* and ***bold italic words***.\n\nFrench: Éléonore, façade. German: Größe. Spanish: corazón.\n\nLight faces: [@light].\n\n## A section heading\n\nInline `code_example` and a block:\n\n```text\nconst answer = 42;\n```\n');
  writeFileSync(path.join(root,'content/references.json'),JSON.stringify([{id:'light',type:'book',title:'Light type'}]));
  writeFileSync(path.join(root,'content/style.csl'),`<style xmlns="http://purl.org/net/xbiblio/csl" version="1.0" class="in-text"><info><title>Synthetic font faces</title><id>https://example.test/font-faces</id><updated>2026-12-07T00:00:00Z</updated></info><citation><layout><group delimiter="; "><text variable="title" font-weight="light"/><text variable="title" font-weight="light" font-style="italic"/></group></layout></citation><bibliography><layout><text variable="title"/></layout></bibliography></style>`);
}
