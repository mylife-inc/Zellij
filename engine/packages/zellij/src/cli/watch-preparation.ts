import { lstat, readdir, realpath, rm, stat } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { resolveContentLocation } from '../../deployment-config.cjs';
import type { ZellijRuntimeOptions } from '../config/runtime';
import { syncAssets } from './sync-assets';
import { writeSearchIndex } from './write-search-index';
import { writePreparedFile } from './write-prepared-file';
import { DEVELOPMENT_REVISION_FILE, readDevelopmentRevision } from '../config/development';

export async function prepareContent(
  options: ZellijRuntimeOptions,
  changes = { search: true, assets: true },
): Promise<void> {
  // Parse the complete site before replacing assets. A partially saved YAML or
  // MDX file should leave the last usable prepared output in place.
  if (changes.search) await writeSearchIndex(options);
  if (changes.assets) await syncAssets(options);
}

interface Snapshot { search: string; assets: string }

/** Polling also works across Docker bind mounts where native events get lost. */
export async function snapshot(options: ZellijRuntimeOptions): Promise<Snapshot> {
  const location = resolveContentLocation(options);
  const physical = async (file: string) => realpath(file).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error;
    return file;
  });
  const [appRoot, contentDir] = await Promise.all([physical(location.appRoot), physical(location.contentDir)]);
  const { configFile } = location;
  const generated = path.join(appRoot, 'public', '_zellij');
  const contentRecords: unknown[] = [contentDir];
  const assetRecords: unknown[] = [contentDir];
  const assetRoot = path.join(contentDir, 'assets');
  const visit = async (file: string, root = false): Promise<void> => {
    if (file === generated) return;
    const records = file === assetRoot || file.startsWith(`${assetRoot}${path.sep}`) ? assetRecords : contentRecords;
    let info;
    try { info = await (root ? stat(file, { bigint: true }) : lstat(file, { bigint: true })); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      records.push([file, 'missing']);
      return;
    }
    if (info.isDirectory()) {
      // Directory mtimes include ignored generated files. Only record their
      // children so an app-root content layout cannot watch its own output.
      // Preparation itself creates public/_zellij. Its parent must not add a
      // snapshot entry when content is the app root; still inspect authored
      // siblings under public so adding/removing them remains observable.
      if (file !== path.dirname(generated)) records.push([file, 'directory']);
      for (const name of (await readdir(file)).sort()) {
        if (['node_modules', '.next', '.git'].includes(name)) continue;
        await visit(path.join(file, name));
      }
    } else {
      records.push([file, String(info.ino), String(info.size), String(info.mtimeNs), String(info.ctimeNs)]);
    }
  };
  await visit(configFile);
  await visit(contentDir, true);
  return { search: JSON.stringify(contentRecords), assets: JSON.stringify(assetRecords) };
}

export interface PreparationWatch {
  /** Resolves when stopped, after any preparation already in progress finishes. */
  done: Promise<void>;
  close: () => Promise<void>;
}

export async function watchPreparation(
  options: ZellijRuntimeOptions = {},
  settings: { intervalMs?: number; signal?: AbortSignal; onError?: (error: unknown) => void } = {},
): Promise<PreparationWatch> {
  const controller = new AbortController();
  const stop = () => controller.abort();
  settings.signal?.addEventListener('abort', stop, { once: true });
  if (settings.signal?.aborted) stop();
  const { appRoot } = resolveContentLocation(options);
  const revisionFile = path.join(appRoot, 'public', '_zellij', DEVELOPMENT_REVISION_FILE);
  let revision: string | undefined;
  const publishRevision = async () => {
    const next = randomUUID();
    const { basePath } = resolveContentLocation(options);
    await writePreparedFile(revisionFile, JSON.stringify({
      version: 1, revision: next, basePath: basePath ?? '',
      ...(process.env.ZELLIJ_DEV_SESSION ? { session: process.env.ZELLIJ_DEV_SESSION } : {}),
    }));
    revision = next;
  };
  let applied: Snapshot;
  try {
    applied = await snapshot(options);
    await prepareContent(options);
    await publishRevision();
  } catch (error) {
    settings.signal?.removeEventListener('abort', stop);
    throw error;
  }
  console.log('[zellij] Watching content; browsers reload after successful preparation.');
  const done = (async () => {
    let pending: string | undefined;
    let attempted: string | undefined = JSON.stringify(applied);
    let lastError = '';
    while (!controller.signal.aborted) {
      try {
        await delay(settings.intervalMs ?? 500, undefined, { signal: controller.signal });
        const current = await snapshot(options);
        const key = JSON.stringify(current);
        if (key === attempted) { pending = undefined; continue; }
        // Two equal scans debounce editor rename/write sequences. All work is
        // serial; edits during preparation are picked up on the next scan.
        if (key !== pending) { pending = key; continue; }
        attempted = key;
        pending = undefined;
        await prepareContent(options, { search: current.search !== applied.search, assets: current.assets !== applied.assets });
        // Announce only complete preparation, including asset fingerprints.
        // Invalid edits leave the open browser on its last usable document.
        await publishRevision();
        // Failed preparations must not acknowledge pending asset edits: fixing
        // the prose later still needs to publish both kinds of changes.
        applied = current;
        lastError = '';
      } catch (error) {
        if (controller.signal.aborted) break;
        // Windows readers may temporarily deny an asset-directory rename or
        // prepared-file replacement. The edit is still pending after failure:
        // retry it on later debounced scans without requiring another save.
        // Invalid content and other I/O failures still wait for an authored edit.
        if (process.platform === 'win32'
          && ['EPERM', 'EACCES', 'EBUSY'].includes((error as NodeJS.ErrnoException)?.code ?? '')) {
          attempted = undefined;
        }
        const message = error instanceof Error ? error.message : String(error);
        // Asset swaps use a fresh staging name on every attempt. Ignore only
        // that generated name when deduplicating; report the original error.
        const stagingPrefix = path.join(appRoot, 'public', '_zellij', '.assets-');
        const errorKey = message.split(stagingPrefix).map((part, index) =>
          index === 0 ? part : part.replace(/^[^\\/]+(?=[\\/])/, '<staging>'),
        ).join(stagingPrefix);
        if (errorKey !== lastError) {
          lastError = errorKey;
          if (settings.onError) settings.onError(error);
          else console.error(`[zellij] Preparation failed; watching for a corrected edit.\n${message}`);
        }
      }
    }
  })().finally(async () => {
    settings.signal?.removeEventListener('abort', stop);
    // Do not remove a newer watcher's signal if another session took over.
    if (revision === await readDevelopmentRevision(appRoot)) await rm(revisionFile, { force: true });
  });
  return { done, close: async () => { stop(); await done; } };
}
