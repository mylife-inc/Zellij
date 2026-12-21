// Current-source rich renderer, using the actual native document adapter.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp,mkdir,writeFile,rename,rm} from 'node:fs/promises';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {chromium,webkit} from '@playwright/test';
import {writeCslBook} from './fixtures/csl.mjs';
import {checkCsl} from './check-csl.mjs';
const binary=path.resolve(process.argv[2]||'cli/target/debug/zel');
const adapter=path.resolve(process.argv[3]||'cli/target/debug/examples/hosted_probe_inputs');
assert(process.env.ZEL_ENGINE_CACHE,'Use the current-source test renderer cache');
const root=await mkdtemp(path.join(tmpdir(),'zellij-csl-rich-'));
const captures=path.resolve('engine/test-results/csl-rich');
try {
  const sites=[];
  for(const kind of ['author-date','note','numeric']) {
    const source=path.join(root,kind);writeCslBook(source,kind);
    const hosted=path.join(root,`hosted-${kind}`);await mkdir(hosted);
    execFileSync(adapter,[source,path.join(hosted,'content')],{stdio:'pipe'});
    await writeFile(path.join(hosted,'zel.yaml'),'version: 1\nrenderer: hosted\n');
    execFileSync(binary,['build',hosted,'--target','file','--offline'],{env:{...process.env,PATH:path.join(root,'empty')},stdio:'pipe',timeout:180000});
    const moved=path.join(root,`Moved rich ${kind} 日本`);await rename(path.join(hosted,'site'),moved);sites.push([kind,moved]);
  }
  for(const [engine,launcher] of Object.entries({chromium,webkit})) {
    const browser=await launcher.launch();
    try {
      for(const javaScriptEnabled of [true,false]) {
        const context=await browser.newContext({javaScriptEnabled,offline:engine!=='webkit',serviceWorkers:'block'});
        const requests=[];context.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url());});await context.route(/^https?:/,r=>r.abort());
        const page=await context.newPage();
        for(const [kind,site] of sites)await checkCsl(page,pathToFileURL(site+path.sep).href,captures,`${engine}-${kind}-${javaScriptEnabled}`,{rich:true,kind});
        assert.deepEqual(requests,[]);await context.close();
      }
    }finally{await browser.close();}
  }
  console.log('CSL: rich relocated file sites pass in Chromium/WebKit with JavaScript on/off and no HTTP requests.');
}finally{await rm(root,{recursive:true,force:true});}
