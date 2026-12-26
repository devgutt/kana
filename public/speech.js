// Plays the recorded pronunciations in audio/.
let context;
let playing;
let latest = 0;
const buffers = new Map();

/** Call from a click or key press: browsers only allow sound after one. */
export function unlockAudio() {
  context ??= new AudioContext();
  return context.resume();
}

function load(name) {
  if (!buffers.has(name)) {
    const loading = fetch(`audio/${name}.wav`).then(async (res) => {
      if (!res.ok) throw new Error(`audio/${name}.wav: HTTP ${res.status}`);
      return context.decodeAudioData(await res.arrayBuffer());
    });
    loading.catch(() => buffers.delete(name)); // allow another try
    buffers.set(name, loading);
  }
  return buffers.get(name);
}

export function stopSpeaking() {
  latest++;
  playing?.stop();
  playing = null;
}

export async function speak(name) {
  stopSpeaking();
  const request = latest;
  const unlocked = unlockAudio();
  const buffer = await load(name);
  await unlocked;
  if (request !== latest) return; // a newer sound, or a stop, came in meanwhile
  playing = context.createBufferSource();
  playing.buffer = buffer;
  playing.connect(context.destination);
  playing.start();
}
