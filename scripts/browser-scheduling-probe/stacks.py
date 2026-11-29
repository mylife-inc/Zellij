#!/usr/bin/env python3
"""Failure-only snapshots. No core dumps, arguments, environments or locals."""
import concurrent.futures
import json
import os
from pathlib import Path
import signal
import subprocess
import sys
import time

output = Path(sys.argv[1]); output.mkdir(parents=True, exist_ok=True)
worker_pid = int(sys.argv[2])
parents = {}
for entry in Path('/proc').iterdir():
    if not entry.name.isdigit(): continue
    try:
        stat = (entry / 'stat').read_text().rsplit(')', 1)[1].split()
        parents[int(entry.name)] = {'pid': int(entry.name), 'ppid': int(stat[1]), 'startedTicks': int(stat[19])}
    except (FileNotFoundError, ProcessLookupError, PermissionError): pass

def ownership_chain(pid):
    seen = set(); chain = []
    while pid > 1 and pid not in seen and pid in parents:
        process = parents[pid]
        chain.append(process)
        if pid == worker_pid: return chain
        seen.add(pid); pid = process['ppid']
    return []

processes = []
for entry in Path('/proc').iterdir():
    if not entry.name.isdigit(): continue
    try:
        chain = ownership_chain(int(entry.name))
        if not chain or Path(os.readlink(entry / 'exe')).name != 'WPEWebProcess': continue
        stat = (entry / 'stat').read_text().rsplit(')', 1)[1].split()
        processes.append({'pid': int(entry.name), 'ppid': int(stat[1]), 'startedTicks': int(stat[19]), 'ownershipChain': chain})
    except (FileNotFoundError, ProcessLookupError, PermissionError):
        pass

if len(processes) != 1:
    (output / 'captures.json').write_text(json.dumps({'workerPid': worker_pid,
        'captureError': 'Expected exactly one owned web process; no attachment attempted',
        'processes': processes}, indent=2)+'\n')
    raise SystemExit(1)

def capture(process):
    pid = process['pid']; started = time.time()
    command = ['sudo', '-n', 'timeout', '--signal=INT', '--kill-after=2s', '6s',
               'gdb', '--nx', '--batch', '-p', str(pid),
               '-ex', 'set pagination off', '-ex', 'set print frame-arguments none',
               '-ex', 'set print entry-values no', '-ex', 'set auto-load off',
               '-ex', 'set debuginfod enabled off',
               '-ex', 'info sharedlibrary', '-ex', 'info proc mappings', '-ex', 'thread apply all bt 32', '-ex', 'detach']
    result = subprocess.run(command, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                            text=True, env={**os.environ, 'DEBUGINFOD_URLS': ''})
    log = result.stdout
    (output / f'web-process-{pid}.txt').write_text(log)
    # If timeout terminated the debugger, explicitly resume only the same
    # repository test process. Captures happen after the assertion and state.
    resumed = False
    if result.returncode:
        try:
            stat = Path(f'/proc/{pid}/stat').read_text().rsplit(')', 1)[1].split()
            if int(stat[19]) == process['startedTicks']:
                os.kill(pid, signal.SIGCONT); resumed = True
        except (FileNotFoundError, ProcessLookupError): pass
    return {**process, 'workerPid': worker_pid, 'startedAtEpoch': started, 'elapsedSeconds': time.time()-started,
            'exitCode': result.returncode, 'resumedAfterTimeoutOrError': resumed,
            'hasStackFrames': '\n#0 ' in log}

with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
    captures = list(pool.map(capture, processes))
(output / 'captures.json').write_text(json.dumps(captures, indent=2)+'\n')
print(json.dumps({'webProcesses': len(processes), 'captures': captures}))
