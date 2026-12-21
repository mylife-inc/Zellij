import path from 'node:path';
import { readFile } from 'node:fs/promises';

/** File origins cannot reliably request sibling WebVTT resources. Only
 * resolve files from the already checked, symlink-free export inventory.
 * Authored URLs never become filesystem paths. */
export function captionEncoder(output: string, basePath: string, inventory: readonly string[]) {
  const dir = path.join(output, '_zellij', 'assets') + path.sep;
  const files = new Map(inventory.filter(file => file.startsWith(dir) && /\.vtt$/i.test(file))
    .map(file => [file.slice(dir.length).split(path.sep).join('/'), file]));
  const cache = new Map<string, Promise<string>>();
  return async (src: string) => {
    const prefix = basePath + '/_zellij/assets/';
    if (!src.startsWith(prefix)) return src;
    const name = decodeURIComponent(src.slice(prefix.length).split(/[?#]/, 1)[0]!);
    const file = files.get(name);
    if (!file) throw new Error('Missing WebVTT caption asset: ' + name);
    let data = cache.get(file);
    if (!data) {
      data = readFile(file).then(bytes => 'data:text/vtt;base64,' + bytes.toString('base64'));
      cache.set(file, data);
    }
    return data;
  };
}
