import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const ninjaAsset = /^https:\/\/assets\.poe\.ninja\/poe2\/items\/[a-z\d_./-]+\.webp$/i;
const maxBytes = 512 * 1024;

function isWebp(data: Buffer): boolean {
  return data.length >= 20 && data.length <= maxBytes &&
    data.toString('ascii', 0, 4) === 'RIFF' && data.readUInt32LE(4) + 8 === data.length &&
    data.toString('ascii', 8, 12) === 'WEBP' && /^VP8[ LX]$/.test(data.toString('ascii', 12, 16));
}

// Only download known item paths. Never publish HTML error pages or follow redirects.
async function download(url: string): Promise<Buffer | null> {
  const res = await fetch(url, {
    redirect: 'error', signal: AbortSignal.timeout(10000), headers: { Accept: 'image/webp' }
  });
  if (!res.ok || !res.body || Number(res.headers.get('content-length')) > maxBytes) {
    await res.body?.cancel();
    return null;
  }
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of res.body) {
    size += chunk.length;
    if (size > maxBytes) return null;
    chunks.push(chunk);
  }
  const data = Buffer.concat(chunks);
  return isWebp(data) ? data : null;
}

export async function publishNinjaIcons(
  items: Array<{ iconUrl: string | null }>, cacheDir: string, outDir: string
): Promise<void> {
  const icons = new Map<string, string | null>();
  for (const { iconUrl } of items) {
    if (iconUrl && ninjaAsset.test(iconUrl) && !iconUrl.includes('..')) icons.set(iconUrl, null);
  }
  if (!icons.size) return;
  await mkdir(cacheDir, { recursive: true });
  await mkdir(join(outDir, 'icons'), { recursive: true });
  const queue = icons.keys();
  let hits = 0;
  async function worker() {
    for (const url of queue) {
      const file = createHash('sha256').update(url).digest('hex') + '.webp';
      const cached = join(cacheDir, file);
      let bytes: Buffer | null = await readFile(cached).catch(() => null);
      if (bytes && isWebp(bytes)) {
        hits++;
      } else {
        bytes = await download(url).catch(() => null);
        if (!bytes) {
          await new Promise(resolve => setTimeout(resolve, 750));
          bytes = await download(url).catch(() => null);
        }
        if (!bytes) continue;
        await writeFile(cached, bytes);
      }
      await writeFile(join(outDir, 'icons', file), bytes);
      icons.set(url, './data/icons/' + file);
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker));
  const missing = [...icons.values()].filter(path => !path).length;
  console.log(`[pages-data] Icons: ${icons.size - missing}/${icons.size}, cached: ${hits}`);
  if (missing === icons.size) throw new Error('No valid poe.ninja icons available. Keeping previous deployment.');
  for (const item of items) {
    if (item.iconUrl && /^https:\/\/assets\.poe\.ninja\//i.test(item.iconUrl)) {
      item.iconUrl = icons.get(item.iconUrl) ?? null;
    }
  }
}
