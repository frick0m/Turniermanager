// Geräteeinstellungen der Signale (Spezifikation 5.8, 9): Lautstärke,
// gewählter Ton je Signal (eingebauter Klang oder eigene Datei) und
// Signal-Vorlauf (Doc/Teil5.md, Entscheidungen 8 und 12).

import { BUILTIN_SOUNDS, DEFAULT_SOUND_IDS } from '../audio/sounds.js';

export const SIGNAL_SETTINGS_KEY = 'signals';

/** Signal-Vorlauf in ms (E12): 0 bis 500, kein negativer Wert. Muss unter der Vorausplanung des Players (1 s) bleiben. */
export const LEAD_MIN_MS = 0;
export const LEAD_MAX_MS = 500;
/** Schritte der Knöpfe im Latenztest bzw. in den Einstellungen (E12). */
export const LEAD_STEPS_MS = Object.freeze([-50, -10, 10, 50]);

/** Vorlauf auf ganze ms im erlaubten Bereich; Unbrauchbares wird 0 (sicherer Zustand: kein Vorlauf). */
export function normalizeLeadMs(value) {
  const number = Number(value);
  if (value === null || value === '' || !Number.isFinite(number)) return LEAD_MIN_MS;
  return Math.min(LEAD_MAX_MS, Math.max(LEAD_MIN_MS, Math.round(number)));
}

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
    leadMs: LEAD_MIN_MS,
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
    leadMs: normalizeLeadMs(raw?.leadMs),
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
