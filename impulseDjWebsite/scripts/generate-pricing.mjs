import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));

const packages = read('src/data/packages.json');
const extras = read('src/data/extras.json');

const out = {
  packages: Object.fromEntries(
    packages.map((p) => [p.id, { name: p.name, price: p.price, lights: Boolean(p.hasLights), audio: Boolean(p.hasAudio) }])
  ),
  extras: Object.fromEntries(
    extras
      .filter((e) => e.price !== null || e.quotable)
      .map((e) => [e.id, { name: e.short ?? e.name, price: e.price, max: e.max, quote: e.price === null, requiresAudio: Boolean(e.requiresAudio) }])
  ),
};

mkdirSync(join(root, 'public/api'), { recursive: true });
writeFileSync(join(root, 'public/api/pricing.json'), JSON.stringify(out, null, 2) + '\n');
console.log('pricing.json generated from src/data');
