import { DECKS, SCRIPTS, deckNames, upgradeDecks } from './kana.js';
import { wordFor } from './words.js';
import { clearHistory, exportHistory, importHistory, listSessions, saveSession } from './history.js';
import { cardById, createSession, currentCard, isFinished, percent, results } from './session.js';
import { h, s } from './dom.js';
import { speak, stopSpeaking, unlockAudio } from './speech.js';
import { progressChart } from './chart.js';

const main = document.getElementById('main');
const SESSION_KEY = 'kana.session';
const OPTIONS_KEY = 'kana.options';
const STUDY_NAMES = { kana: 'Kana', words: 'Words' };
const ORDER_NAMES = { sequential: 'Sequential', random: 'Random' };
const FRONT_NAMES = { term: 'Term', pronunciation: 'Pronunciation' };

let strokes = {};
let flipped = false;

// ---------- Browser storage: the session in progress and last options.
// Finished sessions are in history.js.

function load(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}
function store(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.error(err); // Storage is full. Keep studying: the results screen says if saving fails.
  }
}

function loadSession() {
  const saved = load(SESSION_KEY);
  const usable = saved?.cardIds?.length && Array.isArray(saved.answers) && Array.isArray(saved.decks) && saved.cardIds.every(cardById);
  // Sessions from before there was a choice have no `study`.
  return usable ? { study: 'kana', ...saved, decks: upgradeDecks(saved.decks) } : null;
}
let session = loadSession();

function setSession(next) {
  session = next;
  if (next) store(SESSION_KEY, next);
  else localStorage.removeItem(SESSION_KEY);
}

// ---------- Shared pieces

/** "Hiragana Basic", or "Words: Hiragana Basic". */
const sessionName = (x) => (x.study === 'words' ? 'Words: ' : '') + deckNames(x.decks);

/** Asks in a popup on the page. Resolves to true only if the person presses the confirm button. */
function ask({ title, text, confirm }) {
  const dialog = h('dialog', {
    'aria-labelledby': 'dialog-title', 'aria-describedby': 'dialog-text',
    onclick: (e) => e.target === dialog && dialog.close(), // outside the popup
  },
    h('form', { method: 'dialog' },
      h('h2', { id: 'dialog-title' }, title),
      h('p', { id: 'dialog-text' }, text),
      h('div', { class: 'dialog-actions' },
        // First, so it has the focus: pressing Enter or Space by accident is harmless.
        h('button', { value: '' }, 'Cancel'),
        h('button', { value: 'yes', class: 'danger' }, confirm))));
  document.body.append(dialog);
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(dialog.returnValue === 'yes');
    });
  });
}

const kanaSound = (card) => `audio/${card.audio}.wav`;
const wordSound = (word) => `audio/words/${word.audio}.mp3`;
const studyingWords = () => session.study === 'words';
/** The sound of what the card in the session in progress asks for. */
const cardSound = (card) => (studyingWords() ? wordSound(wordFor(card)) : kanaSound(card));

function play(file) {
  speak(file).catch((err) => {
    console.error(err);
    const section = main.querySelector('.card');
    if (section && !section.querySelector('.sound-error')) {
      section.append(h('p', { class: 'sound-error', role: 'alert' }, 'Couldn’t play the sound. Check your connection, then try again.'));
    }
  });
}

const playButton = (file, { style = '', text, label } = {}) =>
  h('button', {
    type: 'button', class: `play ${style}`, 'aria-label': label, onclick: () => play(file),
    // Keep focus where it was, so Space still flips the card after a mouse click here.
    onmousedown: (e) => e.preventDefault(),
  },
    s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' },
      s('path', { d: 'M4 9v6h4l5 4V5L8 9H4z', fill: 'currentColor' }),
      s('path', { d: 'M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round' })),
    text);

/** The word with its kana in blue, for example ね in ねずみ. */
function wordLine(card) {
  const word = wordFor(card);
  const [before, after] = word.word.split(card.term);
  return h('div', { class: 'word' },
    h('span', { class: 'kana', lang: 'ja' }, before, h('b', null, card.term), after),
    h('span', null, h('span', { class: 'word-romaji' }, word.romaji), `\u00a0· ${word.meaning}`),
    playButton(wordSound(word), { style: 'play-icon', label: `Play ${word.romaji}` }));
}

/** A word as large as fits on one line of the card. */
const bigWord = ({ word }) =>
  h('p', { class: 'term whole-word kana', lang: 'ja', style: `--chars: ${[...word].length}` }, word);

const strokeDiagram = (char) =>
  s('svg', { class: 'strokes', viewBox: '0 0 109 109', role: 'img', 'aria-label': `Stroke order for ${char}, ${strokes[char].length} strokes` },
    s('path', { class: 'guide', d: 'M54.5 0V109M0 54.5H109' }),
    strokes[char].map(({ d }) => s('path', { class: 'stroke', d })),
    strokes[char].map(({ x, y }, i) => s('text', { x, y }, String(i + 1))));

// ---------- Start screen

const radio = (name, value, label, checked, disabled) =>
  h('label', { class: 'choice' },
    h('input', { type: 'radio', name, value, checked, disabled }), h('span', null, label));

/** Only iPhones and iPads in Safari: a Home Screen app has its own, safer storage. */
function needsInstallNote() {
  if (navigator.standalone !== false || !matchMedia('(pointer: coarse)').matches) return false;
  try {
    return !listSessions(localStorage).length;
  } catch {
    return false; // there is a history, it just can't be read
  }
}

function renderStart() {
  const last = { study: 'kana', decks: ['hiragana-basic'], order: 'random', front: 'term', ...load(OPTIONS_KEY) };
  const lastDecks = upgradeDecks(last.decks);
  const start = h('button', { type: 'submit', class: 'primary' });

  const read = () => {
    const data = new FormData(form);
    return { study: data.get('study'), decks: data.getAll('deck'), order: data.get('order'), front: data.get('front') };
  };
  const update = () => {
    const { study, decks } = read();
    const count = decks.reduce((n, d) => n + DECKS[d].cards.length, 0);
    start.disabled = !count;
    start.textContent = count ? `Study ${count} ${study === 'words' ? 'words' : 'cards'}` : 'Choose at least one deck';
  };

  const form = h('form', {
    class: 'setup',
    onchange: () => {
      update();
      const options = read();
      if (options.decks.length) store(OPTIONS_KEY, options);
    },
    onsubmit: async (e) => {
      e.preventDefault();
      unlockAudio();
      if (session?.answers.length && !await ask({
        title: 'Start a new session?',
        text: `You have a session in progress, with ${session.answers.length} of ${session.cardIds.length} cards answered. Starting a new one discards it.`,
        confirm: 'Start new session',
      })) return;
      setSession(createSession(read()));
      location.hash = 'study';
    },
  },
    h('fieldset', null, h('legend', null, 'What to study'),
      h('div', { class: 'choices' }, Object.entries(STUDY_NAMES).map(([v, label]) => radio('study', v, label, last.study === v)))),
    h('div', { class: 'scripts' }, Object.entries(SCRIPTS).map(([script, name]) =>
      h('fieldset', null, h('legend', null, name),
        h('div', { class: 'decks' }, Object.entries(DECKS).filter(([, deck]) => deck.script === script).map(([id, deck]) =>
          h('label', { class: 'deck' },
            h('input', { type: 'checkbox', name: 'deck', value: id, checked: lastDecks.includes(id) }),
            h('span', { class: 'kana', lang: 'ja', 'aria-hidden': 'true' }, deck.sample),
            h('span', null, h('b', null, deck.name), h('small', null, `${deck.cards.length} cards`)))))))),
    h('fieldset', null, h('legend', null, 'Order'),
      h('div', { class: 'choices' }, Object.entries(ORDER_NAMES).map(([v, label]) => radio('order', v, label, last.order === v)))),
    h('fieldset', null, h('legend', null, 'Front of card'),
      h('div', { class: 'choices' }, Object.entries(FRONT_NAMES).map(([v, label]) => radio('front', v, label, last.front === v)))),
    start);

  main.replaceChildren(
    h('h1', null, 'Study session'),
    session && h('div', { class: 'resume' },
      h('span', null, h('b', null, isFinished(session) ? 'Finished session not saved yet' : 'Session in progress'),
        h('small', null, `${sessionName(session)}, ${session.answers.length} of ${session.cardIds.length} answered`)),
      h('a', { class: 'button', href: '#study' }, isFinished(session) ? 'Open' : 'Continue')) || '',
    form,
    needsInstallNote()
      ? h('p', { class: 'hint' }, 'Before you start, add Kana to your Home Screen from the Share menu. Safari can delete your history if you don’t open the site for a week.')
      : '');
  update();
}

// ---------- Study screen

function renderCard() {
  flipped = false;
  const card = currentCard(session);
  const done = session.answers.length;
  const total = session.cardIds.length;
  const byEar = session.front === 'pronunciation';

  const flipButton = h('button', { type: 'button', class: 'primary', onclick: flip }, 'Show answer ', h('kbd', null, 'Space'));
  main.replaceChildren(
    h('div', { class: 'progress' },
      h('span', null, `${done + 1} / ${total}`),
      h('progress', { max: total, value: done, 'aria-label': 'Cards answered' }),
      h('button', {
        type: 'button', class: 'quiet', onclick: endSession,
        onmousedown: (e) => e.preventDefault(), // as in playButton
      }, 'End session')),
    h('section', { class: 'card', 'aria-label': 'Card', tabindex: -1 },
      h('p', { class: 'deck-name' }, SCRIPTS[card.script]),
      byEar
        ? [playButton(cardSound(card), { style: 'play-big', text: 'Play again' }), !studyingWords() && card.hint && h('p', { class: 'hint' }, card.hint)]
        : studyingWords() ? bigWord(wordFor(card)) : h('p', { class: 'term kana', lang: 'ja' }, card.term)),
    h('div', { class: 'actions' }, flipButton));
  flipButton.focus();
  if (byEar) play(cardSound(card));
}

const kanaAnswer = (card) => [
  h('div', { class: 'answer' },
    h('p', { class: 'term kana', lang: 'ja' }, card.term),
    h('p', { class: 'romaji' }, card.romaji),
    playButton(kanaSound(card), { style: 'play-icon', label: `Play ${card.romaji}` })),
  h('div', { class: 'diagrams' }, [...card.term].map(strokeDiagram)),
  wordLine(card),
];

function wordAnswer(card) {
  const word = wordFor(card);
  return [
    bigWord(word),
    h('div', { class: 'word-answer' },
      h('p', { class: 'romaji' }, word.romaji),
      playButton(wordSound(word), { style: 'play-icon', label: `Play ${word.romaji}` })),
    h('p', { class: 'meaning' }, word.meaning),
  ];
}

function flip() {
  if (flipped) return;
  flipped = true;
  const card = currentCard(session);
  const section = main.querySelector('.card');
  section.replaceChildren(
    h('p', { class: 'deck-name' }, SCRIPTS[card.script]),
    ...(studyingWords() ? wordAnswer(card) : kanaAnswer(card)));
  main.querySelector('.actions').replaceChildren(
    h('button', { type: 'button', onclick: () => grade(false) }, h('kbd', null, '←'), ' Missed it'),
    h('button', { type: 'button', onclick: () => grade(true) }, 'Got it ', h('kbd', null, '→')));
  // Not on a grade button: a second press of Space must not grade the card.
  section.focus();
  play(cardSound(card));
}

function grade(correct) {
  if (!flipped) return;
  stopSpeaking();
  setSession({ ...session, answers: [...session.answers, correct] });
  if (isFinished(session)) renderResults();
  else renderCard();
}

async function endSession() {
  if (!await ask({
    title: 'End this session?',
    text: 'It won’t be saved to your history.',
    confirm: 'End session',
  })) return;
  setSession(null);
  location.hash = '';
}

document.addEventListener('keydown', (e) => {
  if (!main.querySelector('.card') || document.querySelector('dialog') || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === ' ' && !e.target.closest('button, a')) {
    e.preventDefault();
    flip();
  } else if (e.key === 'ArrowRight' && flipped) {
    grade(true);
  } else if (e.key === 'ArrowLeft' && flipped) {
    grade(false);
  } else if (e.key.toLowerCase() === 'p' && (flipped || session.front === 'pronunciation')) {
    // On a term-first card the sound would give the answer away.
    play(cardSound(currentCard(session)));
  }
});

// ---------- Results

function renderResults() {
  const finished = session;
  const { correct, total, missed } = results(finished);
  const status = h('div', { class: 'save-status', role: 'status' });

  const save = () => {
    try {
      saveSession(localStorage, finished);
    } catch (err) {
      console.error(err);
      status.replaceChildren(
        'Not saved: this browser’s storage is full or can’t be read. ',
        h('button', { type: 'button', onclick: save }, 'Retry'));
      return;
    }
    if (session?.id === finished.id) setSession(null);
    status.replaceChildren('Saved to your history.');
    // Asks the browser not to clear the history when it runs low on space.
    if (listSessions(localStorage).length === 1) navigator.storage?.persist?.().catch(console.error);
  };

  main.replaceChildren(
    h('h1', { tabindex: -1 }, 'Session complete'),
    h('p', { class: 'score' }, `${percent(correct, total)}%`),
    h('p', { class: 'score-detail' }, `${correct} of ${total} right. ${sessionName(finished)}, ${ORDER_NAMES[finished.order].toLowerCase()} order, ${FRONT_NAMES[finished.front].toLowerCase()} on the front.`),
    status,
    missed.length ? h('h2', null, `Missed (${missed.length})`) : '',
    h('ul', { class: 'missed' }, missed.map((c) => {
      const word = finished.study === 'words' && wordFor(c);
      return h('li', null,
        h('span', { class: 'kana', lang: 'ja' }, word ? word.word : c.term),
        h('small', null, word ? word.romaji : c.romaji),
        word && h('small', null, word.meaning));
    })),
    h('div', { class: 'actions' },
      h('a', { class: 'button primary', href: '#' }, 'New session'),
      h('a', { class: 'button', href: '#history' }, 'See history')));
  main.querySelector('h1').focus();
  save();
}

// ---------- History

const only = (script) => (x) => x.decks.every((d) => DECKS[d].script === script);
const FILTERS = {
  all: ['All sessions', () => true],
  hiragana: ['Hiragana', only('hiragana')],
  katakana: ['Katakana', only('katakana')],
  both: ['Both scripts', (x) => !only('hiragana')(x) && !only('katakana')(x)],
};

const STUDY_FILTERS = { all: 'Kana and words', ...STUDY_NAMES };

async function exportToFile() {
  const name = `kana-history-${new Date().toLocaleDateString('sv')}.json`; // sv gives 2026-01-31
  const file = new File([exportHistory(localStorage)], name, { type: 'application/json' });
  // Downloads are unreliable in apps opened from a phone's home screen.
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
    } catch (err) {
      if (err.name !== 'AbortError') throw err; // AbortError: the share sheet was closed
    }
    return;
  }
  const url = URL.createObjectURL(file);
  h('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

async function importFromFile(file) {
  let message;
  try {
    const added = importHistory(localStorage, await file.text());
    message = added ? `Added ${added} ${added === 1 ? 'session' : 'sessions'}.` : 'Nothing new: these sessions are already here.';
  } catch (err) {
    console.error(err);
    message = 'Couldn’t import that file, so nothing changed. Choose a file exported from Kana.';
  }
  if (route() === 'history') renderHistory(message);
}

function backup(isEmpty, message) {
  const status = h('p', { role: 'status' }, message);
  const picker = h('input', {
    type: 'file', accept: '.json,application/json', hidden: true,
    onchange: () => picker.files[0] && importFromFile(picker.files[0]),
  });
  return h('section', { class: 'backup' },
    h('h2', null, 'Backup'),
    h('p', null, 'Your history is saved only in this browser. Export it to keep a copy or move it to another device.'),
    h('div', { class: 'choices' },
      h('button', {
        type: 'button', disabled: isEmpty,
        onclick: () => exportToFile().catch((err) => {
          console.error(err);
          status.replaceChildren('Couldn’t export your history. Try again.');
        }),
      }, 'Export'),
      h('button', { type: 'button', onclick: () => picker.click() }, 'Import'), picker),
    status);
}

function clearSection(count) {
  const sessions = count === 1 ? 'your 1 session' : `all ${count} sessions`;
  const clear = async () => {
    if (!await ask({
      title: 'Clear your history?',
      text: `This deletes ${sessions} and your success rate from this browser. It can’t be undone. To keep a copy, cancel and use Export first.`,
      confirm: 'Clear history',
    })) return;
    try {
      clearHistory(localStorage);
    } catch (err) {
      console.error(err); // it can't be read: the page says so
    }
    renderHistory('Your history was cleared.');
    main.querySelector('h1').focus();
  };
  return h('section', { class: 'backup' },
    h('h2', null, 'Clear history'),
    h('p', null, 'Deletes all your finished sessions from this browser, to start over.'),
    h('button', { type: 'button', class: 'danger-text', onclick: clear }, 'Clear history'));
}

function renderHistory(message) {
  main.replaceChildren(h('h1', { tabindex: -1 }, 'History'));
  let sessions;
  try {
    sessions = listSessions(localStorage);
  } catch (err) {
    console.error(err);
    main.append(h('p', null, 'Couldn’t read the history saved in this browser. It hasn’t been changed.'));
    return;
  }
  if (!sessions.length) {
    main.append(
      h('p', null, 'Finish a session and it will show up here.'),
      h('a', { class: 'button primary', href: '#' }, 'Start a session'),
      backup(true, message));
    return;
  }

  const dateFmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  const when = (x) => dateFmt.format(new Date(x.finishedAt));
  const content = h('div');
  const chosen = { decks: 'all', study: 'all' };
  const show = () => {
    const shown = sessions.filter((x) => FILTERS[chosen.decks][1](x) && ['all', x.study].includes(chosen.study));
    if (!shown.length) return content.replaceChildren(h('p', null, 'No sessions of this kind yet.'));
    content.replaceChildren(
      h('h2', null, 'Success rate'),
      progressChart(shown, (x) => `${when(x)}, ${sessionName(x)}, ${FRONT_NAMES[x.front].toLowerCase()} first`),
      h('h2', null, 'Sessions'),
      h('div', { class: 'table-wrap' }, h('table', null,
        h('thead', null, h('tr', null, ['Date', 'Decks', 'Order', 'Front', 'Right', 'Rate'].map((t, i) =>
          h('th', { scope: 'col', class: i > 3 && 'num' }, t)))),
        h('tbody', null, shown.toReversed().map((x) => h('tr', null,
          h('td', null, when(x)), h('td', null, sessionName(x)),
          h('td', null, ORDER_NAMES[x.order]), h('td', null, FRONT_NAMES[x.front]),
          h('td', { class: 'num' }, `${x.correct} / ${x.total}`),
          h('td', { class: 'num' }, `${percent(x.correct, x.total)}%`)))))));
  };
  main.append(
    h('div', { class: 'filters', onchange: (e) => { chosen[e.target.name] = e.target.value; show(); } },
      h('div', { class: 'choices', role: 'group', 'aria-label': 'Decks' },
        Object.entries(FILTERS).map(([key, [label]]) => radio('decks', key, label, key === 'all'))),
      h('div', { class: 'choices', role: 'group', 'aria-label': 'Kana or words' },
        Object.entries(STUDY_FILTERS).map(([key, label]) => radio('study', key, label, key === 'all')))),
    content,
    backup(false, message),
    clearSection(sessions.length));
  show();
}

// ---------- About

function renderAbout() {
  const link = (href, text) => h('a', { href }, text);
  main.replaceChildren(h('div', { class: 'about' },
    h('h1', null, 'About Kana'),
    h('p', null, 'Flash cards for learning to read hiragana and katakana. Study single kana or whole words: see one or hear its sound, say your answer, then check it and mark whether you got it right.'),
    h('h2', null, 'Works offline'),
    h('p', null, 'After your first visit, the whole app is saved on your device and works with no connection.'),
    h('h2', null, 'Your data stays with you'),
    h('p', null, 'There is no account. Your sessions are saved only in this browser and are never sent anywhere. To keep a copy or move to another device, use Export on the ', link('#history', 'History'), ' page.'),
    h('h2', null, 'On iPhone and iPad'),
    h('p', null, 'Before you start, add Kana to your Home Screen from Safari’s Share menu, and always open it from there. Safari can delete your history if you don’t open the site for a week, and the Home Screen app keeps its own separate history.'),
    h('h2', null, 'Credits'),
    // The licenses require these credits: see AGENTS.md.
    h('p', null, 'Stroke diagrams adapted from ', link('https://kanjivg.tagaini.net', 'KanjiVG'), ', © Ulrich Apel, ',
      link('https://creativecommons.org/licenses/by-sa/3.0/', 'CC BY-SA 3.0'), '. Reduced to stroke paths and number positions.'),
    h('p', null, 'Voice: ', link('https://voicevox.hiroshiba.jp/', 'VOICEVOX'), ':', h('span', { lang: 'ja' }, '玄野武宏'),
      '. The recordings are not under an open license: see ',
      // A new window, because the Home Screen app has no back button.
      h('a', { href: 'audio/TERMS.txt', target: '_blank' }, 'their terms'), '.')));
}

// ---------- Routing

const route = () => location.hash.slice(1);

function render() {
  stopSpeaking();
  document.querySelector('dialog')?.close(); // for example, the Back button was pressed
  for (const a of document.querySelectorAll('[data-route]')) {
    if (a.dataset.route === (['history', 'about'].includes(route()) ? route() : '')) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  if (route() === 'history') renderHistory();
  else if (route() === 'about') renderAbout();
  else if (route() === 'study' && session) isFinished(session) ? renderResults() : renderCard();
  else renderStart();
}

try {
  const res = await fetch('strokes.json');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  strokes = (await res.json()).strokes;
  addEventListener('hashchange', render);
  render();
} catch (err) {
  console.error(err);
  main.replaceChildren(h('p', null, 'Couldn’t load the app. Check your connection, then reload.'));
}

// Saves the whole app for offline use. Not while developing: edits would seem to have no effect.
if (navigator.serviceWorker && !['localhost', '127.0.0.1'].includes(location.hostname)) {
  navigator.serviceWorker.register('sw.js').catch(console.error);
}
