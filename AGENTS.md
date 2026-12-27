# Working on Kana

Flash card app for hiragana and katakana. Plain HTML/CSS/JS that runs entirely in the
browser and works offline. No packages and no build step: keep it that way unless asked.

**It is public** at https://devgutt.github.io/kana/, and people study with it. Every push
to `main` publishes it, so only push when asked.

## Making a change

1. `npm start`, then open http://localhost:3000. Edits show up on refresh.
2. `npm test`
3. After a push, check that the Publish workflow passed. The new version shows up the
   second time the app is opened: the first time, it downloads in the background.

The offline copy is off on localhost. To test it, serve `public/` under another name, such
as `http://kana.localhost:3002`.

## Protect people's history

- It exists only in each person's browser, in `localStorage` under `kana.history`. Nobody
  can restore it, so a mistake here can't be undone.
- Old history and exported files must always stay readable. If the format has to change,
  raise `version` in `public/history.js` and convert the old one. Version 1 had no `study`
  (`kana` or `words`): its sessions are all `kana`.
- Card ids such as `hiragana:あ` and deck ids such as `hiragana-basic` are saved in it.
  Don't change them. A words session saves the id of each word's kana. Keep `upgradeDecks`:
  older sessions may use `hiragana` or `katakana`.
- Only Clear history on the History page deletes it, after a warning.
- Unreadable history must raise an error, never be replaced with an empty one.
- The app sends nothing anywhere. Don't add analytics, web fonts or other outside requests.

## Where things are

| File | What it does |
|---|---|
| `public/kana.js` | The card list and the six decks. Katakana is derived from hiragana |
| `public/words.js` | Each kana's example word, its romaji and meaning: on the back of kana cards, and the card itself in a words session |
| `public/session.js` | Card order and scoring, with no page code |
| `public/history.js` | Saving, export and import of finished sessions, with no page code |
| `public/app.js` | Start, study, results, history and about screens |
| `public/sw.js` | The offline copy: which files to keep |
| `public/speech.js`, `theme.js`, `chart.js`, `dom.js` | Sound, light/dark mode, chart, HTML helpers |
| `public/strokes.json`, `public/audio/` | Generated files: don't edit by hand |
| `server.js` | Small local server for development only |
| `.github/workflows/deploy.yml` | Tests and publishes |

If the card list changes, run `npm run build:strokes` (needs internet) and
`npm run build:audio` (needs the VOICEVOX engine and ffmpeg: see `scripts/build-audio.mjs`).
If only the words change, add `-- --words`, and `--only nezumi,ringo` for some of them. A renamed
word leaves its old recording behind: delete it, and update the list in `public/sw.js`.

## Easy to break

- A new file in `public/` must be added to the list in `public/sw.js`, or it won't work
  offline. A test checks this.
- The site lives in the `/kana/` folder, so paths must be relative: `app.js`, not `/app.js`.
- Other sites of the same GitHub account share this site's storage. Keep the `kana.` and
  `kana-` prefixes, and never clear all of `localStorage` or all caches.
- Space flips the card. Buttons that stay on screen while studying must not take focus on
  a mouse click, or Space will press them instead. See `playButton` in `public/app.js`.
- With the term on the front, kana or word, no sound may play before the flip: it gives away the answer.
- Audio is recorded on purpose. The browser's own speech was silent on the owner's machine.
- Keep the KanjiVG and VOICEVOX credits on the About page and in the README: their terms
  require them.
- Never publish recordings of Apple's system voices, such as Kyoko: its license forbids it.
