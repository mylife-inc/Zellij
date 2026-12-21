import { lstat, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { ASSET_PUBLIC_PREFIX } from '../content/paths';

const types: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.avif': 'image/avif',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.vtt': 'text/vtt',
};

export function mediaPath(url: string, kind: 'image' | 'video' | 'text' = 'image') {
  const relative = url.startsWith(ASSET_PUBLIC_PREFIX + '/')
    ? 'assets/' + url.slice(ASSET_PUBLIC_PREFIX.length + 1)
    : url;
  const name = decodeURIComponent(relative).replace(/^\.\//, '');
  const parts = name.split('/');
  const ext = path.extname(name).toLowerCase();
  const type = types[ext];
  if (
    /[\\:?#\u0000-\u001f]/.test(name) ||
    parts.some((part) => !part || part === '..' || part === '.') ||
    !type?.startsWith(kind + '/')
  ) {
    throw new Error('Expected a supported local ' + kind + ' below the document folder: ' + url);
  }
  return { name, parts, ext, type: type! };
}

/** Never crawl adjacent files. Only read explicit, local media references
 * below the document root. CLI canonicalizes the source before invoking us. */
export function documentAssets(root: string, print?: string) {
  let budget = 48 * 1024 * 1024;
  const files = new Map<string, { result: string; size: number }>();
  return async function asset(url: string, kind: 'image' | 'video' | 'text' = 'image') {
    const { name, parts, ext, type } = mediaPath(url, kind);
    if (print && !['.jpg', '.jpeg', '.png'].includes(ext)) {
      throw new Error('PDF images require PNG or JPEG: ' + url);
    }
    const previous = files.get(name);
    if (previous) {
      // Repeated HTML references each inline their own copy of the media.
      if (!print && (budget -= previous.size) < 0) throw new Error('Document media exceeds 48 MiB.');
      return previous.result;
    }
    let file = root;
    for (const [i, part] of parts.entries()) {
      file = path.join(file, part);
      const stat = await lstat(file).catch(() => undefined);
      if (!stat || stat.isSymbolicLink() || !(i + 1 === parts.length ? stat.isFile() : stat.isDirectory())) {
        throw new Error('Missing media or unsupported link: ' + url);
      }
      if (stat.isFile()) {
        budget -= stat.size;
        if (budget < 0) throw new Error('Document media exceeds 48 MiB.');
      }
    }
    const bytes = await readFile(file);
    const result = print
      ? 'assets/figure-' + files.size + ext
      : 'data:' + type + ';base64,' + bytes.toString('base64');
    if (print) await writeFile(path.join(print, result), bytes);
    files.set(name, { result, size: bytes.length });
    return result;
  };
}

export async function documentResources(bundle: string, theme: string) {
  const resource = (file: string) => readFile(path.join(bundle, file), 'utf8');
  const [allStyles, runtime, notices, fonts] = await Promise.all([
    resource('styles.css'),
    resource('runtime.js'),
    resource('THIRD-PARTY-NOTICES.txt'),
    resource('FONT-LICENSES.txt'),
  ]);
  // A standalone document has a single theme. Keep all its language ranges
  // and local fallbacks, without embedding the other themes' font binaries.
  const families = new Set<string>();
  for (const [, token, names] of allStyles.matchAll(/(--zellij-font-[\w-]+):\s*([^;]+);/g)) {
    if (theme.includes('var(' + token + ')')) {
      for (const [, name] of names!.matchAll(/'([^']+)'/g)) families.add(name!);
    }
  }
  const styles = allStyles
    .replace(/@font-face\s*\{[^}]*\}/g, (rule) => {
      const name = rule.match(/font-family:\s*'([^']+)'/)?.[1];
      return name && families.size && !families.has(name) ? '' : rule;
    })
    .replace("url('./licenses.txt')", 'none');
  const urls = new Map<string, string>();
  for (const [url, name] of styles.matchAll(/url\(['"]?\.\/files\/([\w.-]+\.woff2)['"]?\)/g)) {
    if (urls.has(url)) continue;
    const bytes = await readFile(path.join(bundle, 'files', name!));
    urls.set(url, 'url(data:font/woff2;base64,' + bytes.toString('base64') + ')');
  }
  const css = styles.replace(/url\(['"]?\.\/files\/[\w.-]+\.woff2['"]?\)/g, (url) => urls.get(url)!);
  return { css, runtime, notices: notices + '\n' + fonts };
}
