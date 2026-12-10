import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const media = JSON.parse(readFileSync(join(root, 'src/data/media.json'), 'utf8'));
const outPath = join(root, 'src/data/media.generated.json');

let previous = {};
if (existsSync(outPath)) {
  try {
    previous = JSON.parse(readFileSync(outPath, 'utf8')).covers ?? {};
  } catch {
    previous = {};
  }
}

async function soundcloudCover(url) {
  try {
    const res = await fetch(`https://soundcloud.com/oembed?format=json&url=${encodeURIComponent(url)}`, {
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(String(res.status));
    const data = await res.json();
    return data.thumbnail_url || null;
  } catch (err) {
    console.warn(`cover not found for ${url}: ${err.message}`);
    return null;
  }
}

const covers = {};
for (const t of media.soundcloud) {
  const key = `soundcloud:${t.id}`;
  covers[key] = (await soundcloudCover(t.url)) ?? previous[key] ?? null;
}
for (const t of media.youtube) {
  covers[`youtube:${t.id}`] = `https://i.ytimg.com/vi/${t.videoId}/hqdefault.jpg`;
}

writeFileSync(outPath, JSON.stringify({ covers }, null, 2) + '\n');
console.log('media.generated.json written');
