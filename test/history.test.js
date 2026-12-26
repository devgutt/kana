import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clearHistory, exportHistory, importHistory, listSessions, saveSession } from '../public/history.js';
import { createSession } from '../public/session.js';

function fakeStorage() {
  const data = new Map();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)), removeItem: (k) => data.delete(k) };
}
function finished(decks = ['hiragana-basic'], missed = [1, 5]) {
  const s = createSession({ decks, order: 'sequential', front: 'term' });
  s.answers = s.cardIds.map((_, i) => !missed.includes(i));
  return s;
}

test('saves a session once, oldest first', () => {
  const storage = fakeStorage();
  assert.deepEqual(listSessions(storage), []);
  const late = finished();
  assert.equal(saveSession(storage, late, new Date('2026-02-01')), true);
  assert.equal(saveSession(storage, late), false); // a retry is not a duplicate
  saveSession(storage, finished(['katakana-dakuten'], []), new Date('2026-01-01'));
  const [first, second, ...rest] = listSessions(storage);
  assert.equal(rest.length, 0);
  assert.deepEqual([first.decks, first.correct, first.total], [['katakana-dakuten'], 25, 25]);
  assert.deepEqual(second, {
    id: late.id, finishedAt: '2026-02-01T00:00:00.000Z', decks: ['hiragana-basic'], order: 'sequential',
    front: 'term', total: 46, correct: 44, missed: ['hiragana:い', 'hiragana:か'],
  });
});

test('export and import move history between devices without duplicates', () => {
  const [mac, phone] = [fakeStorage(), fakeStorage()];
  const shared = finished();
  saveSession(mac, shared, new Date('2026-01-01'));
  saveSession(mac, finished(), new Date('2026-01-03'));
  saveSession(phone, shared, new Date('2026-01-01'));
  saveSession(phone, finished(), new Date('2026-01-02'));
  assert.equal(importHistory(phone, exportHistory(mac)), 1);
  assert.equal(importHistory(phone, exportHistory(mac)), 0);
  assert.deepEqual(listSessions(phone).map((x) => x.finishedAt.slice(8, 10)), ['01', '02', '03']);
});

test('import accepts the old deck names', () => {
  const [from, to] = [fakeStorage(), fakeStorage()];
  saveSession(from, finished(['hiragana-basic', 'hiragana-dakuten', 'hiragana-combination']));
  const file = JSON.parse(exportHistory(from));
  file.sessions[0].decks = ['hiragana'];
  assert.equal(importHistory(to, JSON.stringify(file)), 1);
  assert.equal(listSessions(to)[0].total, 104);
});

test('a bad file changes nothing', () => {
  const storage = fakeStorage();
  saveSession(storage, finished());
  const before = storage.getItem('kana.history');
  const other = fakeStorage();
  saveSession(other, finished());
  const good = JSON.parse(exportHistory(other));
  const [x] = good.sessions;
  const withSession = (change) => JSON.stringify({ ...good, sessions: [x, { ...x, id: crypto.randomUUID(), ...change }] });
  const bad = [
    '', 'hello', 'null', '[]', '{}', JSON.stringify({ ...good, version: 2 }), JSON.stringify({ ...good, sessions: [null] }),
    withSession({ id: 'x' }), withSession({ finishedAt: 'soon' }), withSession({ decks: [] }), withSession({ decks: ['toString'] }),
    withSession({ decks: ['hiragana-basic', 'hiragana-basic'] }), withSession({ order: 'up' }), withSession({ front: 'romaji' }),
    withSession({ missed: ['katakana:ア'] }), withSession({ missed: ['hiragana:あ', 'hiragana:あ'] }), withSession({ missed: 3 }),
  ];
  for (const text of bad) assert.throws(() => importHistory(storage, text), undefined, text.slice(0, 80));
  assert.equal(storage.getItem('kana.history'), before);
});

test('clearing deletes the history and nothing else', () => {
  const storage = fakeStorage();
  storage.setItem('kana.session', 'in progress');
  storage.setItem('another-app', 'data');
  saveSession(storage, finished());
  clearHistory(storage);
  assert.deepEqual(listSessions(storage), []);
  assert.deepEqual([storage.getItem('kana.session'), storage.getItem('another-app')], ['in progress', 'data']);
  assert.equal(saveSession(storage, finished()), true);
});

test('full storage and unreadable history raise an error and lose nothing', () => {
  const full = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); } };
  assert.throws(() => saveSession(full, finished()), /Quota/);
  const damaged = fakeStorage();
  damaged.setItem('kana.history', '{"half');
  assert.throws(() => saveSession(damaged, finished()));
  assert.throws(() => clearHistory(damaged));
  assert.equal(damaged.getItem('kana.history'), '{"half');
});
