// Real CLI acquisition, failure preservation and relocated file typography.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {mkdtemp,mkdir,readFile,writeFile,readdir,rename,rm} from 'node:fs/promises';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {chromium,webkit} from '@playwright/test';
import {writeFontBook} from './fixtures/book-fonts.mjs';
const binary=path.resolve(process.argv[2]||`cli/target/debug/zel${process.platform==='win32'?'.exe':''}`);
const packages=path.resolve(process.env.ZELLIJ_FONT_PACKAGES||'engine/test-results/font-packages');
const catalog=JSON.parse(await readFile('cli/crates/zellij-core/assets/font-catalog.json','utf8'));
const root=await mkdtemp(path.join(tmpdir(),'zel-book-fonts-'));
const requests=[];
const server=createServer(async(req,res)=>{try{const name=decodeURIComponent(req.url.slice(1));assert(catalog.families.some(f=>f.archive===name));requests.push(name);const bytes=await readFile(path.join(packages,name));res.writeHead(200,{'Content-Length':bytes.length});res.end(bytes);}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const home=path.join(root,'home');
const env={...process.env,ZELLIJ_HOME:home,ZELLIJ_FONT_BASE_URL:`http://127.0.0.1:${server.address().port}`,PATH:path.join(root,'empty')};
async function run(exe,args,expect=0,extra={}) {
  const result=await new Promise((resolve,reject)=>{const p=spawn(exe,args,{env:{...env,...extra},stdio:['ignore','pipe','pipe']});let out='',err='';const timer=setTimeout(()=>{p.kill();reject(new Error(`Timed out: ${args.join(' ')}`));},180000);p.stdout.on('data',b=>out+=b);p.stderr.on('data',b=>err+=b);p.on('error',reject);p.on('close',code=>{clearTimeout(timer);resolve({code,out,err});});});
  assert.equal(result.code,expect,`${args.join(' ')}: ${result.err}`);return result;
}
const hash=b=>createHash('sha256').update(b).digest('hex');
try {
  const source=path.join(root,'book');writeFontBook(source);
  const listed=structuredClone(catalog);for(const family of listed.families) family.files=family.files.map(f=>({weight:null,italic:false,small_caps:false,...f}));
  assert.deepEqual(JSON.parse((await run(binary,['fonts','--json'])).out),listed);
  assert((await run(binary,['fonts','--quiet'])).out.includes('source-serif'));assert.deepEqual(requests,[]);
  await run(binary,['pdf',source,'--check','--offline']);assert.deepEqual(requests,[]);
  await run(binary,['build',source,'--offline'],2);assert.deepEqual(requests,[]);
  await run(binary,['build',source]);
  const wanted=['source-serif','cormorant','plex-mono'];assert.deepEqual(requests.sort(),catalog.families.filter(f=>wanted.includes(f.id)).map(f=>f.archive).sort());
  const cache=path.join(home,'cache/fonts',catalog.release);assert.deepEqual((await readdir(cache)).sort(),wanted.sort());
  const before=hash(await readFile(path.join(source,'site/one.html')));const publication=JSON.parse(await readFile(path.join(source,'site/_zellij/book.json')));
  const count=requests.length;await run(binary,['build',source,'--offline']);assert.equal(requests.length,count);
  const configPath=path.join(source,'zel.yaml');const original=JSON.parse(await readFile(configPath));
  const changed=structuredClone(original);changed.book.typography.body='plex-sans';await writeFile(configPath,JSON.stringify(changed));
  await run(binary,['build',source,'--offline'],2);assert.equal(hash(await readFile(path.join(source,'site/one.html'))),before);
  await writeFile(configPath,JSON.stringify(original));
  const font=path.join(cache,'source-serif','SourceSerif4-Regular.otf');const fontBytes=await readFile(font);await writeFile(font,Buffer.alloc(fontBytes.length));
  await run(binary,['build',source,'--offline'],2);assert.equal(hash(await readFile(path.join(source,'site/one.html'))),before);await writeFile(font,fontBytes);
  const override=structuredClone(original);override.pdf={style:{'body-font':'plex-sans','title-font':'source-serif','code-font':'plex-mono'}};await writeFile(configPath,JSON.stringify(override));
  await run(binary,['build',source,'--offline']);assert.equal(JSON.parse(await readFile(path.join(source,'site/_zellij/book.json'))).revision,publication.revision);assert.equal(requests.length,count);
  await writeFile(configPath,JSON.stringify(original));
  const moved=path.join(root,'Moved book 日本');await rename(path.join(source,'site'),moved);
  const sites=[{name:'portable',root:moved}];
  if(process.env.ZELLIJ_TEST_RICH_FONTS==='1') {
    assert(process.env.ZEL_ENGINE_CACHE,'Use the current-source renderer cache');
    const adapter=path.resolve(process.env.ZEL_HOSTED_ADAPTER||`cli/target/debug/examples/hosted_probe_inputs${process.platform==='win32'?'.exe':''}`);
    for(const edition of ['classic','technical','study']) {
      writeFontBook(source,{edition});const hosted=path.join(root,`hosted-${edition}`);await mkdir(hosted);
      await run(adapter,[source,path.join(hosted,'content')],0,{ZELLIJ_FONT_TEST_ROOT:cache});
      await writeFile(path.join(hosted,'zel.yaml'),'version: 1\nrenderer: hosted\n');
      await run(binary,['build',hosted,'--target','file','--offline']);
      const dest=path.join(root,`Moved rich ${edition} 日本`);await rename(path.join(hosted,'site'),dest);sites.push({name:edition,root:dest});
    }
  }
  for(const name of process.env.ZELLIJ_PORTABLE_BROWSER?.split(',') || ['chromium','webkit']) {
    const launcher={chromium,webkit}[name];
    const browser=await launcher.launch();try {
      for(const site of sites) for(const javaScriptEnabled of [true,false]) {
        const context=await browser.newContext({serviceWorkers:'block',javaScriptEnabled});const http=[],errors=[];
        await context.route(/^https?:/,r=>r.abort());context.on('request',r=>{if(/^https?:/.test(r.url()))http.push(r.url());});
        const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
        await page.goto(pathToFileURL(path.join(site.root,site.name==='portable'?'one.html':'one.html/index.html')).href);
        const container=page.locator('.zellij-book-typography');await container.waitFor();
        const values=await container.evaluate(async el=>{
          await document.fonts.ready;
          const selected=['Source Serif 4','Cormorant','IBM Plex Mono'];
          const loaded=await Promise.all(selected.map(f=>document.fonts.load(`16px "${f}"`)));
          return {body:getComputedStyle(el).fontFamily,heading:getComputedStyle(el.querySelector('h1')).fontFamily,
            section:getComputedStyle(el.querySelector('h2')).fontFamily,code:getComputedStyle(el.querySelector('code')).fontFamily,
            loaded:loaded.map(faces=>faces.filter(f=>f.status==='loaded').length),
            errors:[...document.fonts].filter(f=>f.status==='error' && selected.includes(f.family.replace(/['"]/g,''))).map(f=>f.family)};
        });
        assert(values.body.includes('Source Serif 4'),JSON.stringify(values));assert(values.heading.includes('Cormorant'),JSON.stringify(values));
        assert(values.section.includes('Cormorant'),JSON.stringify(values));assert(values.code.includes('IBM Plex Mono'),JSON.stringify(values));
        assert(values.loaded.every(n=>n>0),JSON.stringify(values));assert.deepEqual(values.errors,[]);assert.deepEqual(http,[]);assert.deepEqual(errors,[]);
        const captures=path.resolve('engine/test-results/book-fonts');await mkdir(captures,{recursive:true});
        if(javaScriptEnabled) for(const width of [1280,390]) {
          await page.setViewportSize({width,height:900});await page.evaluate(()=>document.fonts.ready);
          assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Book typography overflows');
          await page.screenshot({path:path.join(captures,`${name}-${site.name}-${width}.png`),fullPage:true});
        }
        await context.close();console.log(`${name} ${site.name} JS=${javaScriptEnabled}: relocated file fonts and roles, no HTTP or page errors`);
      }
    }finally{await browser.close();}
  }
  console.log('Font acquisition: selected packs only, offline reuse, missing/corrupt cache preservation and print-only isolation passed.');
}finally {await new Promise(r=>server.close(r));await rm(root,{recursive:true,force:true});}
