// Geräteeinstellungen der Signale (Spezifikation 5.8, 9): Lautstärke und
// gewählter Ton je Signal (eingebauter Klang oder eigene Datei).

import { BUILTIN_SOUNDS, DEFAULT_SOUND_IDS } from '../audio/sounds.js';

export const SIGNAL_SETTINGS_KEY = 'signals';

export const SIGNAL_KINDS = Object.freeze(['lineChange', 'end']);

export const SIGNAL_LABELS = Object.freeze({
  lineChange: 'Reihenwechsel',
  end: 'Endsignal',
});

const builtinIds = new Set(BUILTIN_SOUNDS.map((sound) => sound.id));

export function defaultSignalSettings() {
  return {
    volume: 1,
    lineChange: { type: 'builtin', id: DEFAULT_SOUND_IDS.lineChange },
    end: { type: 'builtin', id: DEFAULT_SOUND_IDS.end },
  };
}

function normalizeChoice(choice, kind) {
  if (choice?.type === 'builtin' && builtinIds.has(choice.id)) return { type: 'builtin', id: choice.id };
  if (choice?.type === 'file' && typeof choice.fileId === 'string') {
    return { type: 'file', fileId: choice.fileId, name: String(choice.name ?? choice.fileId) };
  }
  return { type: 'builtin', id: DEFAULT_SOUND_IDS[kind] };
}

/** Gespeicherte (ggf. unvollständige) Einstellungen in gültige Form bringen. */
export function normalizeSignalSettings(raw) {
  const volume = Number(raw?.volume);
  return {
    volume: Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : 1,
    lineChange: normalizeChoice(raw?.lineChange, 'lineChange'),
    end: normalizeChoice(raw?.end, 'end'),
  };
}

/**
 * Gleicher Ton für beide Signale? Dann warnt die App (5.8, 12). Eigene Dateien
 * gelten auch dann als gleich, wenn dieselbe Datei zweimal gewählt wurde
 * (gleicher Dateiname, jede Wahl erzeugt eine eigene Kopie).
 */
export function sameSoundForBoth(settings) {
  const a = settings.lineChange;
  const b = settings.end;
  if (a.type !== b.type) return false;
  if (a.type === 'builtin') return a.id === b.id;
  return a.fileId === b.fileId || a.name.toLowerCase() === b.name.toLowerCase();
}

export function soundLabel(choice) {
  if (choice.type === 'file') return `Eigene Datei: ${choice.name}`;
  return BUILTIN_SOUNDS.find((sound) => sound.id === choice.id)?.label ?? choice.id;
}
