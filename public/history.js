// Finished sessions, kept only in this browser. `storage` is localStorage, or a
// stand-in in the tests.
import { DECKS, upgradeDecks } from './kana.js';
import { results } from './session.js';

const KEY = 'kana.history';
const FORMAT = 'kana-history';

const isDate = (text) => typeof text === 'string' && !Number.isNaN(Date.parse(text));

/** Returns a clean copy of a saved session, or null if it isn't a valid one. */
function readSession(x) {
  if (!x || typeof x !== 'object') return null;
  const { id, finishedAt, order, front, missed } = x;
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/.test(id) || !isDate(finishedAt)) return null;
  if (!['sequential', 'random'].includes(order) || !['term', 'pronunciation'].includes(front)) return null;
  if (!Array.isArray(x.decks) || !Array.isArray(missed)) return null;

  const decks = upgradeDecks(x.decks);
  if (!decks.length || new Set(decks).size !== decks.length || !decks.every((d) => Object.hasOwn(DECKS, d))) return null;
  const cards = new Set(decks.flatMap((d) => DECKS[d].cards.map((c) => c.id)));
  const total = cards.size;
  // delete() is false for a card that isn't in these decks, or is listed twice.
  if (!missed.every((cardId) => cards.delete(cardId))) return null;
  return {
    id, finishedAt: new Date(finishedAt).toISOString(), decks, order, front,
    total, correct: total - missed.length, missed: [...missed],
  };
}

function readAll(text) {
  const data = JSON.parse(text);
  if (data?.format !== FORMAT || data.version !== 1 || !Array.isArray(data.sessions)) {
    throw new Error('Not a Kana history file');
  }
  const sessions = data.sessions.map(readSession);
  if (sessions.includes(null)) throw new Error('The history has a damaged session');
  return sessions;
}

const write = (sessions) => JSON.stringify({ format: FORMAT, version: 1, sessions });

/** Oldest first. Throws if the saved data can't be read, so it is never overwritten. */
export function listSessions(storage) {
  const text = storage.getItem(KEY);
  return text === null ? [] : readAll(text);
}

/** Deletes every finished session, for good. Throws, and deletes nothing, if they can't be read. */
export function clearHistory(storage) {
  listSessions(storage);
  storage.removeItem(KEY);
}

function add(storage, incoming) {
  const saved = listSessions(storage);
  const known = new Set(saved.map((x) => x.id));
  const added = incoming.filter((x) => !known.has(x.id) && known.add(x.id));
  if (added.length) {
    const all = [...saved, ...added].sort((a, b) => Date.parse(a.finishedAt) - Date.parse(b.finishedAt));
    storage.setItem(KEY, write(all));
  }
  return added.length;
}

/** Saves a finished session. Returns false if it was already saved. Throws if storage is full. */
export function saveSession(storage, session, finishedAt = new Date()) {
  const { id, decks, order, front } = session;
  const missed = results(session).missed.map((c) => c.id);
  const clean = readSession({ id, finishedAt: finishedAt.toISOString(), decks, order, front, missed });
  if (!clean) throw new Error('Invalid session');
  return add(storage, [clean]) === 1;
}

export const exportHistory = (storage) => write(listSessions(storage));

/** Adds the sessions that aren't here yet and returns how many. A bad file changes nothing. */
export const importHistory = (storage, text) => add(storage, readAll(text));
