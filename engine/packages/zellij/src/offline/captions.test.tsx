import { it, expect } from 'vitest';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { captionEncoder } from './captions';
import { encode } from './encode';

it('embeds only inventoried local caption tracks for file exports, including a base path', async () => {
  const output = await mkdtemp(path.join(tmpdir(), 'zel-captions-'));
  const file = path.join(output, '_zellij', 'assets', 'narration 1.vtt');
  try {
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, 'WEBVTT\n');
    const convert = captionEncoder(output, '/studio', [file]);
    const src = '/studio/_zellij/assets/narration%201.vtt?v=123';
    expect(JSON.stringify(await encode(<track src={src} />, convert))).toContain('data:text/vtt;base64,V0VCVlRUCg==');
    expect(JSON.stringify(await encode(<track src={src} />))).toContain(src);
    expect(JSON.stringify(await encode(<a href={src}>Notes</a>, convert))).toContain(src);
    expect(await convert('https://example.org/captions.vtt')).toBe('https://example.org/captions.vtt');
    await expect(convert('/studio/_zellij/assets/%2e%2e/other.vtt')).rejects.toThrow('Missing WebVTT');
  } finally {
    await rm(output, { recursive: true, force: true });
  }
});
