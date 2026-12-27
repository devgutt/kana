// Session logic, with no DOM or network access.
import { DECKS } from './kana.js';

const CARDS = new Map(Object.values(DECKS).flatMap((d) => d.cards).map((c) => [c.id, c]));
export const cardById = (id) => CARDS.get(id);

export function shuffle(items, random = Math.random) {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** `study` is 'kana' or 'words': the same cards, showing each kana or its example word. */
export function createSession({ study = 'kana', decks, order, front }) {
  // Follow DECKS order, so hiragana comes before katakana, and basic before the rest.
  const chosen = Object.keys(DECKS).filter((d) => decks.includes(d));
  const ids = chosen.flatMap((d) => DECKS[d].cards.map((c) => c.id));
  return {
    // Lets the history ignore a repeated save of the same session.
    id: crypto.randomUUID(),
    study,
    decks: chosen,
    order,
    front,
    cardIds: order === 'random' ? shuffle(ids) : ids,
    answers: [], // one boolean per card already graded, in cardIds order
  };
}

export const currentCard = (s) => cardById(s.cardIds[s.answers.length]);
export const isFinished = (s) => s.answers.length === s.cardIds.length;
export const percent = (correct, total) => Math.round((correct / total) * 100);

export function results(s) {
  const correct = s.answers.filter(Boolean).length;
  const missed = s.cardIds.filter((_, i) => s.answers[i] === false).map(cardById);
  return { correct, total: s.cardIds.length, missed };
}
