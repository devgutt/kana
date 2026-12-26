// The card list. Katakana is derived from hiragana: every katakana character
// sits exactly 0x60 above its hiragana counterpart in Unicode.

// [row name, kana, romaji]
const BASIC = [
  ['Vowel', 'あ い う え お', 'a i u e o'],
  ['K', 'か き く け こ', 'ka ki ku ke ko'],
  ['S', 'さ し す せ そ', 'sa shi su se so'],
  ['T', 'た ち つ て と', 'ta chi tsu te to'],
  ['N', 'な に ぬ ね の', 'na ni nu ne no'],
  ['H', 'は ひ ふ へ ほ', 'ha hi fu he ho'],
  ['M', 'ま み む め も', 'ma mi mu me mo'],
  ['Y', 'や ゆ よ', 'ya yu yo'],
  ['R', 'ら り る れ ろ', 'ra ri ru re ro'],
  ['W', 'わ を', 'wa wo'],
  ['N (final)', 'ん', 'n'],
];

const DAKUTEN = [
  ['G', 'が ぎ ぐ げ ご', 'ga gi gu ge go'],
  ['Z', 'ざ じ ず ぜ ぞ', 'za ji zu ze zo'],
  ['D', 'だ ぢ づ で ど', 'da ji zu de do'],
  ['B', 'ば び ぶ べ ぼ', 'ba bi bu be bo'],
  ['P', 'ぱ ぴ ぷ ぺ ぽ', 'pa pi pu pe po'],
];

const COMBINATIONS = [
  ['K', 'きゃ きゅ きょ', 'kya kyu kyo'],
  ['S', 'しゃ しゅ しょ', 'sha shu sho'],
  ['T', 'ちゃ ちゅ ちょ', 'cha chu cho'],
  ['N', 'にゃ にゅ にょ', 'nya nyu nyo'],
  ['H', 'ひゃ ひゅ ひょ', 'hya hyu hyo'],
  ['M', 'みゃ みゅ みょ', 'mya myu myo'],
  ['R', 'りゃ りゅ りょ', 'rya ryu ryo'],
  ['G', 'ぎゃ ぎゅ ぎょ', 'gya gyu gyo'],
  ['Z', 'じゃ じゅ じょ', 'ja ju jo'],
  ['B', 'びゃ びゅ びょ', 'bya byu byo'],
  ['P', 'ぴゃ ぴゅ ぴょ', 'pya pyu pyo'],
];

// These pairs sound the same, so audio alone can't tell them apart.
const SAME_SOUND = new Set([...'じぢずづおを']);

const toKatakana = (text) =>
  [...text].map((c) => String.fromCodePoint(c.codePointAt(0) + 0x60)).join('');

const expand = (group, rows) =>
  rows.flatMap(([row, kana, romaji]) => {
    const sounds = romaji.split(' ');
    return kana.split(' ').map((hiragana, i) => ({ hiragana, romaji: sounds[i], row, group }));
  });

const KANA = [
  ...expand('basic', BASIC),
  ...expand('dakuten', DAKUTEN),
  ...expand('combination', COMBINATIONS),
];

export const SCRIPTS = { hiragana: 'Hiragana', katakana: 'Katakana' };
const GROUPS = { basic: 'Basic', dakuten: 'Marks', combination: 'Combinations' };

const buildCards = (script, toTerm) =>
  KANA.map(({ hiragana, romaji, row, group }) => {
    const term = toTerm(hiragana);
    return {
      id: `${script}:${term}`,
      script,
      term,
      romaji,
      group,
      audio: romaji, // audio/<romaji>.wav, shared by kana that sound the same
      // What the voice reads when recording. Always katakana: voices may read a
      // lone は or へ as the particles "wa" and "e", but never ハ or ヘ.
      speech: toKatakana(hiragana),
      hint: SAME_SOUND.has(hiragana) ? `${row} row` : null,
    };
  });

const CARDS = [...buildCards('hiragana', (h) => h), ...buildCards('katakana', toKatakana)];

// One deck per script and group: hiragana-basic, hiragana-dakuten, and so on.
export const DECKS = Object.fromEntries(Object.keys(SCRIPTS).flatMap((script) =>
  Object.entries(GROUPS).map(([group, name]) => {
    const cards = CARDS.filter((c) => c.script === script && c.group === group);
    return [`${script}-${group}`, { script, name, sample: cards[0].term, cards }];
  })));

const decksOf = (script) => Object.keys(DECKS).filter((id) => DECKS[id].script === script);

// Each script used to be a single deck, saved as "hiragana" or "katakana".
const OLD_DECKS = new Map(Object.keys(SCRIPTS).map((script) => [script, decksOf(script)]));
export const upgradeDecks = (ids) => ids.flatMap((id) => OLD_DECKS.get(id) ?? [id]);

/** "Hiragana" for all of its decks, otherwise for example "Hiragana Basic & Marks". */
export const deckNames = (ids) =>
  Object.entries(SCRIPTS).flatMap(([script, name]) => {
    const all = decksOf(script);
    const chosen = all.filter((id) => ids.includes(id));
    if (!chosen.length) return [];
    return chosen.length === all.length ? name : `${name} ${chosen.map((id) => DECKS[id].name).join(' & ')}`;
  }).join(' + ');
