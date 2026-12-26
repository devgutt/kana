import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DECKS, deckNames, upgradeDecks } from '../public/kana.js';
import { createSession, currentCard, isFinished, percent, results } from '../public/session.js';

const { strokes } = JSON.parse(await readFile(new URL('../public/strokes.json', import.meta.url)));
const cardsOf = (script) => Object.values(DECKS).filter((d) => d.script === script).flatMap((d) => d.cards);
const card = (script, term) => cardsOf(script).find((c) => c.term === term);
const HIRAGANA = ['hiragana-basic', 'hiragana-dakuten', 'hiragana-combination'];
const KATAKANA = ['katakana-basic', 'katakana-dakuten', 'katakana-combination'];

for (const [name, script] of [['hiragana', /^\p{Script=Hiragana}+$/u], ['katakana', /^\p{Script=Katakana}+$/u]]) {
  test(`${name} has 104 unique, complete cards in three decks`, () => {
    const cards = cardsOf(name);
    assert.equal(new Set(cards.map((c) => c.id)).size, 104);
    const count = (g) => DECKS[`${name}-${g}`].cards.length;
    assert.deepEqual([count('basic'), count('dakuten'), count('combination')], [46, 25, 33]);
    assert.ok(cards.every((c) => c.id === `${name}:${c.term}`)); // saved answers rely on this
    for (const c of cards) {
      assert.match(c.term, script);
      assert.match(c.romaji, /^[a-z]+$/);
      for (const char of c.term) assert.ok(strokes[char]?.length, `no strokes for ${char}`);
    }
  });
}

test('katakana lines up with hiragana', () => {
  for (const [k, romaji] of [['シ', 'shi'], ['ツ', 'tsu'], ['ン', 'n'], ['ヲ', 'wo'], ['ポ', 'po'], ['ジャ', 'ja']]) {
    assert.equal(card('katakana', k).romaji, romaji);
  }
});

test('speech uses katakana, and only same-sounding kana get a hint', () => {
  assert.equal(card('hiragana', 'は').speech, 'ハ');
  assert.equal(card('hiragana', 'ぢ').hint, 'D row');
  assert.deepEqual(cardsOf('hiragana').filter((c) => c.hint).map((c) => c.term).sort(), [...'じぢずづおを'].sort());
});

test('every card has an audible recording', async () => {
  const cards = Object.values(DECKS).flatMap((d) => d.cards);
  for (const name of new Set(cards.map((c) => c.audio))) {
    const file = await readFile(new URL(`../public/audio/${name}.wav`, import.meta.url));
    let peak = 0;
    for (let i = 44; i < file.length; i += 2) peak = Math.max(peak, Math.abs(file.readInt16LE(i)));
    assert.ok(peak > 20_000, `${name} is too quiet`);
  }
  const shared = cardsOf('hiragana').filter((c, _, all) => all.some((o) => o !== c && o.audio === c.audio));
  assert.deepEqual(shared.map((c) => c.term).sort(), [...'じぢずづ'].sort());
});

test('sequential puts hiragana first; random keeps every card', () => {
  const seq = createSession({ decks: [...KATAKANA, ...HIRAGANA], order: 'sequential', front: 'term' });
  assert.equal(seq.cardIds.length, 208);
  assert.deepEqual([seq.cardIds[0], seq.cardIds[1], seq.cardIds[104]], ['hiragana:あ', 'hiragana:い', 'katakana:ア']);
  const rnd = createSession({ decks: [...KATAKANA, ...HIRAGANA], order: 'random', front: 'term' });
  assert.notDeepEqual(rnd.cardIds, seq.cardIds);
  assert.deepEqual([...rnd.cardIds].sort(), [...seq.cardIds].sort());
});

test('a session has only the cards of the chosen decks', () => {
  const s = createSession({ decks: ['katakana-basic', 'hiragana-dakuten'], order: 'sequential', front: 'term' });
  assert.deepEqual([s.cardIds.length, s.cardIds[0], s.cardIds[25]], [71, 'hiragana:が', 'katakana:ア']);
});

test('old deck names still work, and deck names stay short', () => {
  assert.deepEqual(upgradeDecks(['hiragana', 'katakana']), [...HIRAGANA, ...KATAKANA]);
  assert.deepEqual(upgradeDecks(['hiragana-basic']), ['hiragana-basic']);
  assert.equal(deckNames([...HIRAGANA, ...KATAKANA]), 'Hiragana + Katakana');
  assert.equal(deckNames(['hiragana-basic', 'hiragana-dakuten', 'katakana-basic']), 'Hiragana Basic & Marks + Katakana Basic');
});

test('scoring', () => {
  const s = createSession({ decks: HIRAGANA, order: 'sequential', front: 'term' });
  assert.equal(currentCard(s).term, 'あ');
  s.answers = s.cardIds.map((_, i) => i !== 1 && i !== 5);
  assert.ok(isFinished(s));
  const r = results(s);
  assert.deepEqual([r.correct, r.total, r.missed.map((c) => c.term)], [102, 104, ['い', 'か']]);
  assert.equal(percent(r.correct, r.total), 98);
});
