// Service worker: keeps a copy of the whole app, so it works with no connection.
// A new file in public/ must be added to these lists. The tests check that.
const FILES = [
  './', 'index.html', 'style.css', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png',
  'apple-touch-icon.png', 'social.png', 'strokes.json',
  'app.js', 'chart.js', 'dom.js', 'history.js', 'kana.js', 'session.js', 'speech.js', 'theme.js',
  'words.js',
  'audio/TERMS.txt',
];
const SOUNDS = `
  a ba be bi bo bu bya byo byu cha chi cho chu da de do e fu ga ge gi go gu gya gyo gyu ha
  he hi ho hya hyo hyu i ja ji jo ju ka ke ki ko ku kya kyo kyu ma me mi mo mu mya myo myu
  n na ne ni no nu nya nyo nyu o pa pe pi po pu pya pyo pyu ra re ri ro ru rya ryo ryu sa
  se sha shi sho shu so su ta te to tsu u wa wo ya yo yu za ze zo zu
`.trim().split(/\s+/).map((name) => `audio/${name}.wav`);
const WORDS = `
  aisu atama banana basho beddo benri biiru bijutsu booru botan boushi budou burashi
  byakudan byouki byunto chairo chansu chiizu chijimi chikara chokin chooku chuubu chuui
  dango dansu debyuu deeto denwa dorama douro eesu egao furai futon gabyou gakki garasu
  geemu genki gimon gitaa gohan gorira guai gurasu gyaku gyappu gyooza gyouza gyuuniku
  haato hanaji happa happyaku hasami heiwa herupu hikari hinto hoppe hotaru hoteru
  hyahhoo hyaku hyou hyoushi hyuuga hyuuzu ichigo iruka jaguchi janpu jiinzu jikan jooku
  jouzu junbi juusu kamera kanazuchi kazoku keeki kemuri kikyou kimono kippu kiui koara
  kodomo kurasu kuruma kyabetsu kyaku kyonen kyuubu kyuuri makura masuku matoryooshika
  megane meron midori mikan miruku moderu moufu musuko muudo myaku myanmaa myouga myouji
  myuuto naifu namae netto nezumi nimotsu nitto nohara nooto nurui nuudoru nyaa nyanko
  nyokki nyoubou nyuushi nyuusu oiru okane pasuta petto piano pittari posuto puuru
  pyon-yan pyonto pyuuma pyuutto rajio rakuda regyuraa rekishi remon ribon ringo robii
  roppyaku rouka rubii rusu ryaku ryama ryokou ryukku ryuu sakana sanbyaku sarada seeru
  sekai shashin shawaa shigoto shiiru shippo shoppu shouyu shurui shuuto soosu souji
  suika sukii tamago taoru te-wo-furu tegami terebi toire tokei tsuaa tsukue tsuzuki
  usagi uuru wain watashi wotaku yagi yasai yotto yoyaku yubiwa yuuro zarigani zasshi
  zenbu zerii zonbi zou zubon zutsuu
`.trim().split(/\s+/).map((name) => `audio/words/${name}.mp3`);

// Publishing replaces "dev" with the commit, so every new version gets a fresh copy.
const VERSION = 'dev';
// GitHub Pages sites of one account share their caches: only ever touch our own.
const PREFIX = 'kana-';
const CACHE = PREFIX + VERSION;

self.addEventListener('install', (event) => {
  self.skipWaiting(); // the page that is open keeps its code; the next one gets the new version
  event.waitUntil(caches.open(CACHE).then((cache) =>
    cache.addAll([...FILES, ...SOUNDS, ...WORDS].map((file) => new Request(file, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  event.respondWith(caches.open(CACHE)
    .then((cache) => cache.match(request, { ignoreSearch: true, ignoreVary: true }))
    .then((saved) => saved ?? fetch(request)));
});
