// Regenerates public/strokes.json from KanjiVG (https://kanjivg.tagaini.net,
// (c) Ulrich Apel, CC BY-SA 3.0). Only needed if the card list changes.
import { writeFile } from 'node:fs/promises';
import { DECKS } from '../public/kana.js';

const COMMIT = '9b39713b8901dbd8ac7fc69d27935168e3e44553';
const chars = [...new Set(Object.values(DECKS).flatMap((d) => d.cards).flatMap((c) => [...c.term]))].sort();

async function load(char) {
  const code = char.codePointAt(0).toString(16).padStart(5, '0');
  const res = await fetch(`https://raw.githubusercontent.com/KanjiVG/kanjivg/${COMMIT}/kanji/${code}.svg`);
  if (!res.ok) throw new Error(`${char} (${code}): HTTP ${res.status}`);
  const svg = await res.text();
  const paths = [...svg.matchAll(/<path\b[^>]*?\sd="([MmCcSsLlHhVvZzQqTtAa0-9 ,.\-]+)"/g)].map((m) => m[1]);
  const numbers = [...svg.matchAll(/<text transform="matrix\(1 0 0 1 ([\d.-]+) ([\d.-]+)\)">(\d+)<\/text>/g)]
    .map((m) => ({ x: Number(m[1]), y: Number(m[2]), n: Number(m[3]) }));
  if (!paths.length || paths.length !== numbers.length || numbers.some((t, i) => t.n !== i + 1)) {
    throw new Error(`${char}: ${paths.length} strokes but numbers ${numbers.map((t) => t.n)}`);
  }
  return [char, paths.map((d, i) => ({ d, x: numbers[i].x, y: numbers[i].y }))];
}

const strokes = Object.fromEntries(await Promise.all(chars.map(load)));
await writeFile(new URL('../public/strokes.json', import.meta.url), JSON.stringify({
  source: 'KanjiVG, (c) Ulrich Apel, https://kanjivg.tagaini.net, modified (reduced to stroke paths and number positions)',
  license: 'CC BY-SA 3.0, https://creativecommons.org/licenses/by-sa/3.0/',
  strokes,
}, null, 1));
console.log(`Wrote ${Object.keys(strokes).length} characters`);
