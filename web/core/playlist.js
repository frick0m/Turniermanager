// Playlist und Wiedergabeposition der Musik (Spezifikation 7.2, 7.3).
//
// Reine Funktionen ohne Zeit, DOM oder Plattform: unter Node testbar.
// Die Playlist ist eine Geräteeinstellung (9) und gehört nicht zum Turnier.
//
// - Titel werden über ihren Namen relativ zum Musikordner identifiziert
//   (z. B. „Pause/Titel 1.mp3“). So funktioniert der Export auf ein anderes Gerät.
// - Die Wiedergabeposition („Runde“) merkt sich den zuletzt gestarteten Titel,
//   die in dieser Runde schon gespielten Titel und – bei Zufall – den vorab
//   gezogenen nächsten Titel, damit er angezeigt werden kann.
// - Fortsetzen: Ein neuer Start beginnt mit dem Titel nach dem zuletzt gespielten.
// - Zufall ohne Wiederholung: Jeder Titel läuft einmal, bevor sich einer wiederholt.
// - Zu jedem Titel werden Dauer und Interpret/Titel aus der Datei gemerkt (`tags`:
//   fehlt = noch nicht gelesen, leer = Datei ohne Angaben). Beides dient nur der Anzeige.
// - Import: eigene Exportdatei (JSON) oder M3U eines anderen Programms (m3u.js).

import { cleanTagText } from './id3.js';
import { createTrackMatcher, m3uEntries } from './m3u.js';

export const MUSIC_SETTINGS_KEY = 'music';
export const PLAYLIST_FORMAT = 'turniermanager-playlist';
export const PLAYLIST_FORMAT_VERSION = 1;

/** Ausblenddauer in ms: Standard 1,5 s, 0 = sofort (7.3). */
export const DEFAULT_FADE_MS = 1500;
export const MAX_FADE_MS = 10_000;
export const DEFAULT_MUSIC_VOLUME = 0.8;
/** Obergrenze gegen unsinnig große Importe. */
export const MAX_PLAYLIST_TRACKS = 5000;
const MAX_NAME_LENGTH = 1000;

const emptyRound = () => ({ current: null, played: [], upcoming: null });

export function defaultMusicSettings() {
  return {
    tracks: [],
    shuffle: false,
    repeat: false,
    volume: DEFAULT_MUSIC_VOLUME,
    fadeMs: DEFAULT_FADE_MS,
    round: emptyRound(),
  };
}

const isTrackName = (name) => typeof name === 'string' && name.length > 0 && name.length <= MAX_NAME_LENGTH;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function normalizeEntry(entry) {
  if (!isTrackName(entry?.name)) return null;
  const durationMs = Number.isFinite(entry.durationMs) && entry.durationMs > 0 ? Math.round(entry.durationMs) : null;
  const tags = normalizeTags(entry.tags);
  return { name: entry.name, ...(durationMs !== null && { durationMs }), ...(tags && { tags }) };
}

function normalizeTags(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const title = cleanTagText(raw.title);
  const artist = cleanTagText(raw.artist);
  return { ...(title && { title }), ...(artist && { artist }) };
}

/** Bringt gespeicherte bzw. unbekannte Daten in eine gültige Form; Unbekanntes entfällt. */
export function normalizeMusicSettings(raw) {
  const base = defaultMusicSettings();
  if (!raw || typeof raw !== 'object') return base;
  const seen = new Set();
  const tracks = [];
  for (const entry of Array.isArray(raw.tracks) ? raw.tracks : []) {
    const normalized = normalizeEntry(entry);
    if (!normalized || seen.has(normalized.name) || tracks.length >= MAX_PLAYLIST_TRACKS) continue;
    seen.add(normalized.name);
    tracks.push(normalized);
  }
  const round = raw.round && typeof raw.round === 'object' ? raw.round : {};
  const played = [...new Set((Array.isArray(round.played) ? round.played : []).filter((name) => seen.has(name)))];
  return {
    tracks,
    shuffle: raw.shuffle === true,
    repeat: raw.repeat === true,
    volume: Number.isFinite(raw.volume) ? clamp(raw.volume, 0, 1) : base.volume,
    fadeMs: Number.isFinite(raw.fadeMs) ? clamp(Math.round(raw.fadeMs), 0, MAX_FADE_MS) : base.fadeMs,
    round: {
      current: seen.has(round.current) ? round.current : null,
      played,
      upcoming: seen.has(round.upcoming) ? round.upcoming : null,
    },
  };
}

// ---------------------------------------------------------------- Bearbeiten

export function trackNames(settings) {
  return settings.tracks.map((track) => track.name);
}

export function containsTrack(settings, name) {
  return settings.tracks.some((track) => track.name === name);
}

/** Hängt Titel an; bereits enthaltene werden übergangen. */
export function addTracks(settings, names) {
  const present = new Set(trackNames(settings));
  const added = [];
  for (const name of names) {
    if (!isTrackName(name) || present.has(name)) continue;
    if (settings.tracks.length + added.length >= MAX_PLAYLIST_TRACKS) break;
    present.add(name);
    added.push({ name });
  }
  return added.length === 0 ? settings : { ...settings, tracks: [...settings.tracks, ...added] };
}

/** Entfernt einen Titel; er verschwindet auch aus der Wiedergabeposition. */
export function removeTrack(settings, index) {
  const removed = settings.tracks[index];
  if (!removed) return settings;
  const { round } = settings;
  return {
    ...settings,
    tracks: settings.tracks.filter((_, i) => i !== index),
    round: {
      current: round.current === removed.name ? null : round.current,
      played: round.played.filter((name) => name !== removed.name),
      upcoming: round.upcoming === removed.name ? null : round.upcoming,
    },
  };
}

export function moveTrack(settings, from, to) {
  if (from === to || !settings.tracks[from] || to < 0 || to >= settings.tracks.length) return settings;
  const tracks = [...settings.tracks];
  const [moved] = tracks.splice(from, 1);
  tracks.splice(to, 0, moved);
  return { ...settings, tracks };
}

export function clearTracks(settings) {
  return { ...settings, tracks: [], round: emptyRound() };
}

/** Bekannte Dauer eines Titels eintragen (z. B. nach dem Laden der Metadaten). */
export function setTrackDuration(settings, name, durationMs) {
  if (!Number.isFinite(durationMs) || durationMs <= 0) return settings;
  const rounded = Math.round(durationMs);
  let changed = false;
  const tracks = settings.tracks.map((track) => {
    if (track.name !== name || track.durationMs === rounded) return track;
    changed = true;
    return { ...track, durationMs: rounded };
  });
  return changed ? { ...settings, tracks } : settings;
}

/**
 * Gelesene Angaben mehrerer Titel eintragen.
 * @param {Map<string, { title?: string, artist?: string }>} tagsByName
 */
export function setTrackTags(settings, tagsByName) {
  let changed = false;
  const tracks = settings.tracks.map((track) => {
    const tags = normalizeTags(tagsByName.get(track.name));
    if (!tags || (track.tags && track.tags.title === tags.title && track.tags.artist === tags.artist)) return track;
    changed = true;
    return { ...track, tags };
  });
  return changed ? { ...settings, tracks } : settings;
}

/** „Von vorn beginnen“: Position und Zufallsreihenfolge zurücksetzen (7.3). */
export function resetRound(settings) {
  return { ...settings, round: emptyRound() };
}

/** Zufall umschalten; der vorab gezogene nächste Titel wird neu bestimmt. */
export function setShuffle(settings, shuffle, isAvailable, random) {
  const next = { ...settings, shuffle: Boolean(shuffle), round: { ...settings.round, upcoming: null } };
  return withUpcoming(next, isAvailable, random);
}

// ---------------------------------------------------------------- Abspielfolge

function pickRandom(candidates, random) {
  return candidates[Math.min(candidates.length - 1, Math.floor(random() * candidates.length))];
}

/**
 * Kandidat für den nächsten Titel.
 * @returns {{ name: string, newRound: boolean } | null}
 */
function nextCandidate(settings, isAvailable, random) {
  const names = trackNames(settings).filter(isAvailable);
  if (names.length === 0) return null;
  const { current, played, upcoming } = settings.round;
  const playedSet = new Set(played);

  if (settings.shuffle) {
    // Der vorab gezogene Titel gilt, solange er noch passt (er wird ja angezeigt).
    const open = names.filter((name) => !playedSet.has(name));
    if (open.length > 0) {
      return { name: open.includes(upcoming) ? upcoming : pickRandom(open, random), newRound: false };
    }
    if (!settings.repeat) return null;
    if (names.includes(upcoming)) return { name: upcoming, newRound: true };
    // Neue Runde, neu gemischt; der eben gespielte Titel nicht direkt noch einmal.
    const fresh = names.length > 1 ? names.filter((name) => name !== current) : names;
    return { name: pickRandom(fresh, random), newRound: true };
  }

  const all = trackNames(settings);
  const currentIndex = all.indexOf(current);
  const start = currentIndex >= 0 ? currentIndex + 1 : 0;
  for (let index = start; index < all.length; index += 1) {
    const name = all[index];
    // Ist der zuletzt gespielte Titel nicht mehr enthalten, gelten schon gespielte als erledigt.
    if (isAvailable(name) && (currentIndex >= 0 || !playedSet.has(name))) return { name, newRound: false };
  }
  return settings.repeat ? { name: names[0], newRound: true } : null;
}

function withUpcoming(settings, isAvailable, random) {
  if (!settings.shuffle) return { ...settings, round: { ...settings.round, upcoming: null } };
  const candidate = nextCandidate({ ...settings, round: { ...settings.round, upcoming: null } }, isAvailable, random);
  return { ...settings, round: { ...settings.round, upcoming: candidate?.name ?? null } };
}

/**
 * Bei Zufall den nächsten Titel vorab ziehen, falls der gemerkte nicht mehr
 * passt (z. B. nach Bearbeiten der Playlist oder fehlendem Titel).
 */
export function ensureUpcoming(settings, isAvailable, random) {
  if (!settings.shuffle) return settings.round.upcoming === null ? settings : withUpcoming(settings, isAvailable, random);
  const candidate = nextCandidate(settings, isAvailable, () => 0);
  if (candidate?.name === settings.round.upcoming || (!candidate && settings.round.upcoming === null)) return settings;
  return withUpcoming(settings, isAvailable, random);
}

/** Name des folgenden Titels für die Anzeige, null am Ende der Playlist. */
export function upcomingTrack(settings, isAvailable) {
  const candidate = nextCandidate(settings, isAvailable, () => 0);
  if (!settings.shuffle) return candidate?.name ?? null;
  return candidate && candidate.name === settings.round.upcoming ? candidate.name : null;
}

/**
 * Nächsten Titel starten (Start nach Stopp, Ende eines Titels, „nächster Titel“).
 * @param {boolean} [startAgain] am Ende ohne „Wiederholen“ eine neue Runde beginnen (manueller Start)
 * @returns {{ name: string | null, settings: object }} name null = Ende der Playlist
 */
export function advance(settings, isAvailable, random, { startAgain = false } = {}) {
  let candidate = nextCandidate(settings, isAvailable, random);
  if (!candidate && startAgain) {
    const restarted = resetRound(settings);
    candidate = nextCandidate(restarted, isAvailable, random);
    if (candidate) candidate = { ...candidate, newRound: true };
  }
  if (!candidate) return { name: null, settings };
  const { name, newRound } = candidate;
  const played = newRound ? [name] : [...settings.round.played.filter((p) => p !== name), name];
  const next = { ...settings, round: { current: name, played, upcoming: null } };
  return { name, settings: withUpcoming(next, isAvailable, random) };
}

/**
 * „Vorheriger Titel“: der davor gespielte Titel der Runde. Gibt es keinen,
 * beginnt der aktuelle von vorn (name = aktueller Titel).
 */
export function previous(settings, isAvailable, random) {
  const { played, current } = settings.round;
  for (let index = played.length - 2; index >= 0; index -= 1) {
    const name = played[index];
    if (!isAvailable(name)) continue;
    const next = {
      ...settings,
      round: { current: name, played: played.slice(0, index + 1), upcoming: settings.shuffle ? current : null },
    };
    return { name, settings: next.shuffle ? next : withUpcoming(next, isAvailable, random) };
  }
  return { name: current && isAvailable(current) ? current : null, settings };
}

/** Anzahl, Gesamtdauer (bekannter Titel) und noch nicht gespielte Titel (7.2). */
export function playlistSummary(settings) {
  const played = new Set(settings.round.played);
  let durationMs = 0;
  let unknown = 0;
  for (const track of settings.tracks) {
    if (track.durationMs) durationMs += track.durationMs;
    else unknown += 1;
  }
  return {
    count: settings.tracks.length,
    durationMs,
    unknownDurations: unknown,
    unplayed: settings.tracks.filter((track) => !played.has(track.name)).length,
  };
}

// ---------------------------------------------------------------- Export/Import

/** Exportdatei: Titel relativ zum Musikordner (7.2). */
export function exportPlaylist(settings) {
  return `${JSON.stringify({
    format: PLAYLIST_FORMAT,
    formatVersion: PLAYLIST_FORMAT_VERSION,
    tracks: trackNames(settings),
  }, null, 2)}\n`;
}

/**
 * Liest eine Playlist-Datei – Export des Turniermanagers (JSON) oder M3U eines
 * anderen Programms – und ordnet die Titel dem Musikordner dieses Geräts zu.
 * @param {string} content Inhalt der Datei als Text
 * @param {Iterable<string>} availableNames Titel im Musikordner
 * @returns {{ ok: true, names: string[], missing: string[] } | { ok: false, error: string }}
 */
export function parsePlaylistImport(content, availableNames) {
  const text = content.trimStart();
  return text.startsWith('{') || text.startsWith('[')
    ? parseExportFile(text, new Set(availableNames))
    : parseM3uFile(text, availableNames);
}

function parseExportFile(content, available) {
  let data;
  try {
    data = JSON.parse(content);
  } catch {
    return { ok: false, error: 'Die Datei ist keine gültige Playlist (kein JSON).' };
  }
  if (data?.format !== PLAYLIST_FORMAT || !Array.isArray(data.tracks)) {
    return { ok: false, error: 'Die Datei ist keine Playlist des Turniermanagers.' };
  }
  if (!Number.isInteger(data.formatVersion) || data.formatVersion > PLAYLIST_FORMAT_VERSION) {
    return { ok: false, error: 'Die Playlist stammt von einer neueren Programmversion.' };
  }
  return collectImport(data.tracks, (name) => (available.has(name) ? name : null));
}

function parseM3uFile(content, availableNames) {
  const entries = m3uEntries(content);
  if (entries.length === 0) return { ok: false, error: 'Die Datei enthält keine Titel.' };
  return collectImport(entries, createTrackMatcher(availableNames));
}

/**
 * Gefundene Titel in der Reihenfolge der Datei, ohne Doppelte; nicht gefundene
 * Einträge so, wie sie in der Datei stehen (7.2: werden aufgelistet).
 * @param {unknown[]} entries
 * @param {(entry: string) => string | null} resolve Eintrag → Titel im Musikordner
 */
function collectImport(entries, resolve) {
  const names = [];
  const missing = [];
  const seenNames = new Set();
  const seenMissing = new Set();
  for (const entry of entries.slice(0, MAX_PLAYLIST_TRACKS)) {
    if (!isTrackName(entry)) continue;
    const name = resolve(entry);
    if (name === null) {
      if (!seenMissing.has(entry)) missing.push(entry);
      seenMissing.add(entry);
    } else if (!seenNames.has(name)) {
      names.push(name);
      seenNames.add(name);
    }
  }
  return { ok: true, names, missing };
}

/** Ersetzt die Playlist durch importierte Titel; die Position beginnt neu (7.2). */
export function replaceTracks(settings, names) {
  return addTracks(clearTracks(settings), names);
}
