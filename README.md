# Kana

Flash cards for studying hiragana and katakana, with self-graded sessions and a history of
your success rate.

**Open it at https://devgutt.github.io/kana/**

Each script has three decks, and a session can use any mix of them:

| Deck | Examples | Cards per script |
|---|---|---|
| Basic | あ か さ | 46 |
| Marks (dakuten and handakuten) | が ざ ぱ | 25 |
| Combinations (yōon) | きゃ しゅ | 33 |

A session can study **kana** or **words**. With words, each card is a common word that uses
the deck's kana, such as ねずみ for ね, and its back shows the romaji and meaning.

The back of each kana card shows the stroke order and a common word that uses the kana, with its
meaning and a recording.

Shortcuts while studying: Space shows the answer, → got it, ← missed it, P plays the sound.

## Use it offline

The first visit saves the whole app in the browser (about 5 MB). After that it works with
no connection.

- **iPhone or iPad:** in Safari, choose Share, then Add to Home Screen. Do this before you
  start studying: the Home Screen app keeps its own history, and Safari can delete the
  history of a site you don't open for a week.
- **Mac:** in Safari, choose File > Add to Dock. In Chrome, use the install button in the
  address bar.
- **Android:** in Chrome, choose Add to Home screen from the menu.

A new version downloads in the background and appears the next time you open the app.

## Your history

There is no account and no server. Finished sessions are saved only in your browser, so
each device has its own history, and clearing the browser's data for this site deletes it.

The History page has three buttons for that:

- **Export** saves your history to a file, as a backup or to move it to another device.
- **Import** adds the sessions from that file. Ones you already have are skipped.
- **Clear history** deletes all finished sessions from this browser, after a warning. It can't
  be undone.

A session in progress also stays in the browser until you finish it. Sessions you end
early are not recorded.

## Change the code

Needs Node 24 or newer. There is nothing to install and no build step.

```sh
npm start    # http://localhost:3000
npm test
```

Pushing to `main` runs the tests and publishes `public/` to GitHub Pages. `AGENTS.md` has
more detail for anyone, or any coding agent, changing the code.

## Credits

- **Stroke diagrams:** `public/strokes.json` is adapted from
  [KanjiVG](https://kanjivg.tagaini.net), © Ulrich Apel, and is licensed under
  [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). Changes: reduced to
  stroke paths and number positions. `npm run build:strokes` regenerates it.
- **Voice:** VOICEVOX:玄野武宏 (Kurono Takehiro), made with [VOICEVOX](https://voicevox.hiroshiba.jp/). The
  recordings in `public/audio` are not under an open license. To reuse them, follow
  [their terms](public/audio/TERMS.txt). `npm run build:audio` regenerates them.
