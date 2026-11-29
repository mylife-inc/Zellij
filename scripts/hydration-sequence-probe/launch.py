"""Bounded CPU comparison, recording counters without process arguments or environments."""
import json
import os
from pathlib import Path
import subprocess
import sys
import time

profile, output_name, *command = sys.argv[1:]
assert profile in ('available', 'one-cpu') and command
output = Path(output_name)
output.mkdir(parents=True, exist_ok=True)
allowed = sorted(os.sched_getaffinity(0))
selected = allowed if profile == 'available' else allowed[:1]
os.sched_setaffinity(0, selected)
metadata = {'profile': profile, 'allowedCpus': allowed, 'selectedCpus': selected,
            'cpuModel': next((x.split(':', 1)[1].strip() for x in Path('/proc/cpuinfo').read_text().splitlines() if x.startswith('model name')), None),
            'startedAtEpoch': time.time()}
(output / 'host.json').write_text(json.dumps(metadata, indent=2) + '\n')
child = subprocess.Popen(command)
try:
    with (output / 'host-samples.jsonl').open('w') as samples:
        while True:
            samples.write(json.dumps({'atEpoch': time.time(),
                'cpu': [line for line in Path('/proc/stat').read_text().splitlines() if line.split()[0] in [f'cpu{i}' for i in selected]],
                'memory': [line for line in Path('/proc/meminfo').read_text().splitlines() if line.startswith(('MemAvailable:', 'SwapFree:'))]}) + '\n')
            samples.flush()
            try:
                code = child.wait(timeout=1)
                break
            except subprocess.TimeoutExpired:
                pass
    metadata.update(completedAtEpoch=time.time(), exitCode=code)
    (output / 'host.json').write_text(json.dumps(metadata, indent=2) + '\n')
    sys.exit(code)
finally:
    if child.poll() is None:
        child.terminate()
