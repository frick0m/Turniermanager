// Eingebaute Signaltöne (Spezifikation 5.8): Die App erzeugt sie selbst per
// Klangsynthese (Web Audio), es werden keine Tondateien ausgeliefert.
// Jeder Klang wird einmal vorab in einen Audiopuffer gerendert („vorgeladen“),
// damit das Abspielen ohne Verzögerung vorausgeplant werden kann.

export const BUILTIN_SOUNDS = Object.freeze([
  { id: 'buzzer-low', label: 'Hupe tief' },
  { id: 'buzzer-high', label: 'Hupe hoch' },
  { id: 'horn', label: 'Zweiklang-Horn' },
  { id: 'beeps', label: 'Dreifach-Piepton' },
]);

/** Standardtöne: deutlich unterscheidbar (5.7, 5.8). */
export const DEFAULT_SOUND_IDS = Object.freeze({
  lineChange: 'buzzer-low',
  end: 'horn',
});

/** Kurzer Ton des Latenztests (Doc/Teil5.md, E11); nicht als Signalton wählbar. */
export const LATENCY_CLICK_ID = 'latency-click';

/**
 * Klangrezepte: Abschnitte mit Startzeit und Dauer in Sekunden, je Abschnitt
 * Oszillatoren mit Wellenform, Frequenz und Pegel.
 */
const RECIPES = Object.freeze({
  // Latenztest: kurz und mit harter Flanke, damit der Einsatz klar hörbar ist.
  [LATENCY_CLICK_ID]: [
    { start: 0, duration: 0.08, voices: [{ type: 'square', frequency: 1200, gain: 0.45 }] },
  ],
  // Klassische Hallenhupe: rau, tief, gut hörbar über Lärm.
  'buzzer-low': [
    { start: 0, duration: 1.1, voices: [
      { type: 'sawtooth', frequency: 155, gain: 0.45 },
      { type: 'square', frequency: 233, gain: 0.25 },
      { type: 'sawtooth', frequency: 311, gain: 0.15 },
    ] },
  ],
  'buzzer-high': [
    { start: 0, duration: 0.9, voices: [
      { type: 'square', frequency: 440, gain: 0.35 },
      { type: 'sawtooth', frequency: 660, gain: 0.25 },
    ] },
  ],
  // Endsignal: wechselnder Zweiklang, deutlich länger als der Buzzer.
  horn: [0, 1, 2, 3].map((n) => ({
    start: n * 0.6,
    duration: 0.55,
    voices: n % 2 === 0
      ? [{ type: 'sawtooth', frequency: 659, gain: 0.35 }, { type: 'triangle', frequency: 1318, gain: 0.2 }]
      : [{ type: 'sawtooth', frequency: 494, gain: 0.35 }, { type: 'triangle', frequency: 988, gain: 0.2 }],
  })),
  beeps: [0, 1, 2].map((n) => ({
    start: n * 0.3,
    duration: 0.18,
    voices: [{ type: 'square', frequency: 1000, gain: 0.4 }],
  })),
});

const ATTACK_S = 0.008;
const RELEASE_S = 0.04;

export function soundDuration(id) {
  const recipe = RECIPES[id];
  return Math.max(...recipe.map((part) => part.start + part.duration));
}

/**
 * Rendert einen eingebauten Klang in einen Audiopuffer.
 * @param {string} id
 * @param {object} [options]
 * @param {number} [options.sampleRate]
 * @param {typeof OfflineAudioContext} [options.OfflineContext]
 * @returns {Promise<AudioBuffer>}
 */
export async function renderBuiltinSound(id, { sampleRate = 48000, OfflineContext = globalThis.OfflineAudioContext } = {}) {
  const recipe = RECIPES[id];
  if (!recipe) throw new Error(`Unbekannter Klang „${id}“`);
  const seconds = soundDuration(id) + 0.05;
  const ctx = new OfflineContext(1, Math.ceil(seconds * sampleRate), sampleRate);
  for (const part of recipe) {
    const envelope = ctx.createGain();
    const end = part.start + part.duration;
    envelope.gain.setValueAtTime(0, part.start);
    envelope.gain.linearRampToValueAtTime(1, part.start + ATTACK_S);
    envelope.gain.setValueAtTime(1, end - RELEASE_S);
    envelope.gain.linearRampToValueAtTime(0, end);
    envelope.connect(ctx.destination);
    for (const voice of part.voices) {
      const oscillator = ctx.createOscillator();
      oscillator.type = voice.type;
      oscillator.frequency.value = voice.frequency;
      const level = ctx.createGain();
      level.gain.value = voice.gain;
      oscillator.connect(level).connect(envelope);
      oscillator.start(part.start);
      oscillator.stop(end);
    }
  }
  return ctx.startRendering();
}
