// Regenerates the recordings in public/audio with a VOICEVOX voice: the kana, and the example
// words in public/audio/words. Only needed if the cards, the words or the voice change.
// Needs ffmpeg, to compress the words. Start the engine first (a 2 GB download the first time):
//   docker run --rm -p 127.0.0.1:50021:50021 voicevox/voicevox_engine:cpu-latest
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { DECKS } from '../public/kana.js';
import { WORDS, toRomaji } from '../public/words.js';

const ENGINE = process.env.VOICEVOX_URL || 'http://127.0.0.1:50021';
// Changing the voice also changes the credit: public/app.js, README.md and audio/TERMS.txt.
const { values: options } = parseArgs({ options: {
  voice: { type: 'string', default: '玄野武宏' },
  out: { type: 'string', default: fileURLToPath(new URL('../public/audio/', import.meta.url)) },
  only: { type: 'string' }, // for samples: --only a,shi,nezumi
  words: { type: 'boolean' }, // leave the kana as they are
} });
const RATE = 24000; // what the engine produces
const LEAD_IN = Math.round(RATE * 0.15); // speakers waking up can swallow the first instant
const PEAK = 0.85 * 32767;

function wav(samples) {
  const data = Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength);
  const head = Buffer.alloc(44);
  head.write('RIFF', 0); head.writeUInt32LE(36 + data.length, 4); head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22);
  head.writeUInt32LE(RATE, 24); head.writeUInt32LE(RATE * 2, 28);
  head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34);
  head.write('data', 36); head.writeUInt32LE(data.length, 40);
  return Buffer.concat([head, data]);
}

function samplesOf(file) {
  for (let at = 12; at < file.length;) {
    const size = file.readUInt32LE(at + 4);
    if (file.toString('latin1', at, at + 4) === 'data') {
      return Array.from({ length: size / 2 }, (_, i) => file.readInt16LE(at + 8 + i * 2));
    }
    at += 8 + size + (size % 2);
  }
  throw new Error('No audio data');
}

async function call(path, params, body) {
  const res = await fetch(`${ENGINE}${path}?${new URLSearchParams(params)}`, body === undefined ? {} : {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status} ${await res.text()}`);
  return res;
}

const speakers = await (await call('/speakers')).json();
const speaker = speakers.find((x) => x.name === options.voice)?.styles.find((x) => x.name === 'ノーマル')?.id;
if (speaker === undefined) throw new Error(`No voice called ${options.voice}`);

/** Reads text, or katakana spelled out as sounds if it has a ' to mark the accent. */
async function read(text) {
  const query = await (await call('/audio_query', { text, speaker }, null)).json();
  if (text.includes('\'')) {
    query.accent_phrases = await (await call('/accent_phrases', { text, is_kana: true, speaker }, null)).json();
  }
  return query;
}

async function record(name, query) {
  query.speedScale = 0.8;
  query.outputSamplingRate = RATE;
  query.outputStereo = false;
  const voice = samplesOf(Buffer.from(await (await call('/synthesis', { speaker }, query)).arrayBuffer()));
  const loudest = voice.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
  if (loudest < 500) throw new Error(`${name}: silent recording`);
  const out = new Int16Array(LEAD_IN + voice.length);
  voice.forEach((v, i) => { out[LEAD_IN + i] = Math.round((v / loudest) * PEAK); });
  return wav(out);
}

async function buildKana([name, kana]) {
  // This voice makes a single ン too short to hear. Two last about as long as a normal one.
  const spoken = kana === 'ン' ? 'ンン' : kana;
  // Spelled out, so it isn't read as a word.
  await writeFile(`${options.out}/${name}.wav`, await record(name, await read(`${spoken}'`)));
}

// Long vowels and を, as they sound: the voice returns ソオジ for そうじ.
const sounds = (kana) => toRomaji(kana).replace(/[^a-z]/g, '').replace(/ou/g, 'oo').replace(/ei/g, 'ee').replace(/wo/g, 'o');

async function buildWord([name, { word, speech }]) {
  const query = await read(speech);
  const heard = query.accent_phrases.flatMap((p) => p.moras).map((m) => m.text).join('');
  if (sounds(heard) !== sounds(word)) throw new Error(`${word} would be read as ${heard}`);
  const mp3 = execFileSync('ffmpeg', ['-v', 'error', '-i', '-', '-b:a', '64k', '-f', 'mp3', '-'], { input: await record(name, query) });
  await writeFile(`${options.out}/words/${name}.mp3`, mp3);
}

const only = options.only?.split(',');
const chosen = (entries) => [...new Map(entries)].filter(([name]) => !only || only.includes(name));
const kana = options.words ? [] : chosen(Object.values(DECKS).flatMap((d) => d.cards).map((c) => [c.audio, c.speech]));
const words = chosen([...WORDS.values()].map((w) => [w.audio, w]));
await mkdir(`${options.out}/words`, { recursive: true });
for (const sound of kana) await buildKana(sound);
for (const word of words) await buildWord(word);
console.log(`Wrote ${kana.length} kana and ${words.length} words with VOICEVOX:${options.voice}`);
