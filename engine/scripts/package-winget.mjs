// Publication retries must generate identical bytes, independent of source mtimes.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { lstat, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export async function packageWinget(source, destination) {
  const names = (await readdir(source)).sort();
  assert.deepEqual(names, ['Shebka.Zel.installer.yaml', 'Shebka.Zel.locale.en-US.yaml', 'Shebka.Zel.yaml']);
  const files = [];
  for (const name of names) {
    const file = path.join(source, name), stat = await lstat(file);
    assert(stat.isFile() && !stat.isSymbolicLink(), 'WinGet manifests must be regular files');
    files.push({ name, data: (await readFile(file)).toString('base64') });
  }
  const archive = execFileSync(process.platform === 'win32' ? 'python' : 'python3', ['-X', 'utf8', '-c', String.raw`
import base64, io, json, sys, zipfile
output = io.BytesIO()
with zipfile.ZipFile(output, 'w', compression=zipfile.ZIP_STORED) as archive:
 for file in json.load(sys.stdin):
  info = zipfile.ZipInfo(file['name'], date_time=(1980,1,1,0,0,0))
  info.create_system = 3
  info.external_attr = 0o100644 << 16
  archive.writestr(info, base64.b64decode(file['data']))
sys.stdout.buffer.write(output.getvalue())
`], { input: JSON.stringify(files), maxBuffer: 1024 * 1024, timeout: 30_000 });
  await writeFile(destination, archive, { flag: 'wx' });
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  assert.equal(process.argv.length, 4, 'Usage: package-winget.mjs <manifest-directory> <archive.zip>');
  await packageWinget(...process.argv.slice(2));
}
