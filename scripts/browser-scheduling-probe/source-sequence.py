#!/usr/bin/env python3
"""Compare two compiled product styles on each host; no injected style override."""
import hashlib,json,os
from pathlib import Path
import shutil,subprocess,sys,tempfile,time
order,output=sys.argv[1:]
assert order in ('forward','reverse')
root=Path(__file__).resolve().parents[2]
app=root/'examples/showcase'
output=Path(output).resolve()
baseline='95a387fb8272a789b4a4f906793d293b2098372e'
candidate='af1ecfabde10627b4da3baa8909fe7f15c2f0c2e'
css='engine/packages/zellij/src/styles/chrome.css'
expected=subprocess.check_output(['git','diff','--name-only',baseline,candidate],cwd=root,text=True).splitlines()
assert expected==[css],expected
old=subprocess.check_output(['git','show',baseline+':'+css],cwd=root)
new=subprocess.check_output(['git','show',candidate+':'+css],cwd=root)
assert (root/css).read_bytes()==old
builds=Path(tempfile.mkdtemp(prefix='zellij-header-builds-',dir=os.environ.get('RUNNER_TEMP')))
# The workflow built the unchanged engine/showcase before this command.
shutil.move(app/'.next',builds/'baseline')
(root/css).write_bytes(new)
for workspace in ['@shebka/zellij','@shebka/zellij-showcase']:
 subprocess.run(['npm','run','build','--workspace',workspace],cwd=root,check=True)
shutil.move(app/'.next',builds/'candidate')
record={'order':order,'casesPerArm':32,'baseline':baseline,'candidate':candidate,
 'css':{'path':css,'baselineSha256':hashlib.sha256(old).hexdigest(),'candidateSha256':hashlib.sha256(new).hexdigest()},'arms':[]}
arms=[('baseline-before','baseline'),('candidate','candidate'),('baseline-after','baseline')]
if order=='reverse': arms=[('candidate-before','candidate'),('baseline','baseline'),('candidate-after','candidate')]
exit_code=0
for arm,build in arms:
 target=output/arm;target.mkdir(parents=True,exist_ok=False)
 cache=Path(tempfile.mkdtemp(prefix='zellij-source-cache-',dir=os.environ.get('RUNNER_TEMP')))
 assert not list(cache.iterdir())
 shutil.copytree(builds/build,app/'.next',symlinks=True)
 env={**os.environ,'PROBE_CASES':'32','PROBE_SCREENSHOTS':'true','PROBE_RESULTS':str(target/'playwright'),
      'PROBE_VARIANT':'showcase-control','MESA_SHADER_CACHE_DIR':str(cache)}
 for key in ['GALLIVM_DEBUG','GALLIVM_PERF','GALLIUM_DRIVER','LIBGL_ALWAYS_SOFTWARE','WEBKIT_SKIA_ENABLE_CPU_RENDERING']:env.pop(key,None)
 started=time.time();print(f'Starting compiled {arm}: 32 cases, two workers, one CPU',flush=True)
 with (target/'browser.log').open('w') as log:
  result=subprocess.run([sys.executable,str(root/'scripts/browser-scheduling-probe/run.py'),'one-cpu',str(target/'host'),
   'npx','playwright','test','--config','playwright.scheduling.config.ts','--workers','2'],cwd=app,env=env,stdout=log,stderr=subprocess.STDOUT)
 files=[p for p in cache.rglob('*') if p.is_file()]
 record['arms'].append({'name':arm,'build':build,'startedAtEpoch':started,'elapsedSeconds':time.time()-started,
  'exitCode':result.returncode,'cacheInitiallyEmpty':True,'cachePath':str(cache),
  'cacheFilesAfter':len(files),'cacheBytesAfter':sum(p.stat().st_size for p in files)})
 (output/'sequence.json').write_text(json.dumps(record,indent=2)+'\n')
 shutil.rmtree(app/'.next')
 report=target/'playwright/results.json'
 if not report.exists():raise SystemExit(f'Missing {arm} report')
 subprocess.run(['node',str(root/'scripts/report-browser-results.mjs'),str(report)],check=True)
 if result.returncode:exit_code=1
raise SystemExit(exit_code)
