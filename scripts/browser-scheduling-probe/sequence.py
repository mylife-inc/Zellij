#!/usr/bin/env python3
"""Within-runner comparisons; each arm has a fresh browser and Mesa disk cache."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time

order, output = sys.argv[1:]
if order not in ('forward', 'reverse'):
    raise SystemExit('order must be forward or reverse')
root = Path(__file__).resolve().parents[2]
output = Path(output).resolve()
treatments = ['no-optimization', 'header-instant-backdrop', 'header-no-backdrop']
if order == 'reverse': treatments.reverse()
arms = ['default-before', *treatments, 'default-after']
record = {'order': order, 'casesPerArm': 16, 'arms': []}
exit_code = 0
for arm in arms:
    target = output / arm
    target.mkdir(parents=True, exist_ok=False)
    cache = Path(tempfile.mkdtemp(prefix='zellij-compiler-cache-', dir=os.environ.get('RUNNER_TEMP')))
    assert not list(cache.iterdir())
    env = {**os.environ, 'PROBE_CASES': '16', 'PROBE_SCREENSHOTS': 'true',
           'PROBE_RESULTS': str(target / 'playwright'),
           'PROBE_VARIANT': arm if arm.startswith('header-') else 'showcase-control',
           'GALLIVM_DEBUG': 'perf', 'MESA_SHADER_CACHE_DIR': str(cache)}
    env.pop('GALLIVM_PERF', None)
    if arm == 'no-optimization': env['GALLIVM_PERF'] = 'nopt'
    started = time.time()
    print(f'Starting {arm}: 16 cases, two workers, one CPU, new empty Mesa cache', flush=True)
    with (target / 'browser.log').open('w') as log:
        result = subprocess.run([sys.executable, str(root / 'scripts/browser-scheduling-probe/run.py'),
            'one-cpu', str(target / 'host'), 'npx', 'playwright', 'test',
            '--config', 'playwright.scheduling.config.ts', '--workers', '2'],
            cwd=root / 'examples/showcase', env=env, stdout=log, stderr=subprocess.STDOUT)
    record['arms'].append({'name': arm, 'startedAtEpoch': started, 'elapsedSeconds': time.time()-started,
        'exitCode': result.returncode, 'cacheInitiallyEmpty': True, 'cachePath': str(cache)})
    (output / 'sequence.json').write_text(json.dumps(record, indent=2)+'\n')
    report = target / 'playwright/results.json'
    if report.exists():
        subprocess.run(['node', str(root / 'scripts/report-browser-results.mjs'), str(report)], check=True)
    else:
        raise SystemExit(f'{arm} did not produce a report; stop this comparison')
    if result.returncode: exit_code = 1
raise SystemExit(exit_code)
