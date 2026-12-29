// Musiksteuerung (Spezifikation 7): verbindet Geräteeinstellung „music“,
// Musikordner der Plattform, Playlist-Logik (core/playlist.js) und Player.
//
// - Musik startet nur auf Knopfdruck, nie automatisch (7). Nach dem Ende eines
//   Titels folgt der nächste, solange Musik erlaubt ist.
// - Wird Musik unzulässig (Spiel- oder Penaltyblock), wird sie ausgeblendet und
//   gestoppt (`setAllowed(false)`); die Position bleibt für den nächsten Start.
// - Nicht abspielbare oder fehlende Titel werden übersprungen und gekennzeichnet.
// - Fehler der Musik werden nur gemeldet und berühren Timer und Signale nie.

import * as pl from '../core/playlist.js';
import { PlatformErrorCode } from '../platform/contract.js';
import { canHaveTags } from './trackTags.js';

export const MusicStatus = Object.freeze({
  STOPPED: 'stopped',
  PLAYING: 'playing',
  PAUSED: 'paused',
  /** wird ausgeblendet */
  STOPPING: 'stopping',
});

export const MUSIC_NOT_ALLOWED_HINT = 'Musik nur in Pausenblöcken oder ohne laufendes Turnier';

/** So viele gelesene Titel werden gemeinsam übernommen, damit die Anzeige nicht je Titel neu entsteht. */
const TAG_BATCH_SIZE = 20;

/** Anzeigename: „Interpret – Titel“ aus der Datei, sonst Pfad ohne Dateiendung. */
export function trackLabel(name, tags = null) {
  if (tags?.title) return tags.artist ? `${tags.artist} – ${tags.title}` : tags.title;
  return name.replace(/\.[^./]+$/, '');
}

/**
 * @param {object} deps
 * @param {object} deps.platform Plattformschnittstelle (settings, media)
 * @param {ReturnType<import('../audio/musicPlayer.js').createMusicPlayer>} deps.player
 * @param {(message: string, id?: string) => void} [deps.onWarning] Banner
 * @param {() => number} [deps.random]
 * @param {(url: string) => Promise<number|null>} [deps.probeDuration] Dauer eines Titels in ms
 * @param {(url: string) => Promise<{ title?: string, artist?: string }>} [deps.readTags] Angaben aus der Datei
 */
export function createMusicController({
  platform, player, onWarning = () => {}, random = Math.random, probeDuration = null, readTags = null,
}) {
  let settings = pl.defaultMusicSettings();
  let folder = null;
  let folderProblem = null;
  let tracks = [];
  let byName = new Map();
  const failed = new Set(); // in dieser Sitzung nicht abspielbare Titel
  let allowed = true;
  let status = MusicStatus.STOPPED;
  let current = null; // { name, preview }
  let playToken = 0;
  let probing = false;
  let readingTags = false;
  const unreadableTags = new Set(); // in dieser Sitzung nicht lesbar, nicht erneut versuchen
  const outdatedTags = new Set(); // nach „Neu einlesen“ erneut lesen, bis dahin gilt die alte Angabe
  let version = 0;
  let cachedView = null;
  const listeners = new Set();

  const isAvailable = (name) => byName.has(name) && !failed.has(name);
  const ok = () => ({ ok: true });
  const hint = (message) => ({ ok: false, hint: message });

  function changed() {
    version += 1;
    cachedView = null;
    for (const listener of listeners) listener();
  }

  async function persist() {
    try {
      await platform.settings.set(pl.MUSIC_SETTINGS_KEY, settings);
    } catch (error) {
      onWarning(`Musikeinstellungen konnten nicht gespeichert werden: ${error.message}`, 'music-save');
    }
  }

  function update(next, { save = true } = {}) {
    if (next === settings) return;
    settings = next;
    if (save) persist();
    changed();
  }

  /** Nach Änderungen an Playlist oder Ordner: vorab gezogenen Zufallstitel prüfen. */
  function refreshUpcoming() {
    update(pl.ensureUpcoming(settings, isAvailable, random));
  }

  async function refreshTracks() {
    folderProblem = null;
    if (!folder) {
      tracks = [];
    } else {
      try {
        tracks = await platform.media.listTracks();
      } catch (error) {
        tracks = [];
        folderProblem = error?.code === PlatformErrorCode.FOLDER_UNAVAILABLE
          ? `Musikordner „${folder.name}“ ist nicht lesbar – bitte prüfen oder neu wählen.`
          : `Musikordner konnte nicht gelesen werden: ${error.message}`;
        onWarning(folderProblem, 'music-folder');
      }
    }
    byName = new Map(tracks.map((track) => [track.name, track]));
    changed();
  }

  /** Dauer unbekannter Titel im Hintergrund ermitteln (Anzeige der Gesamtdauer, 7.2). */
  async function probeDurations() {
    if (!probeDuration || probing) return;
    probing = true;
    try {
      let found = false;
      for (const track of settings.tracks) {
        if (track.durationMs || !isAvailable(track.name)) continue;
        let durationMs = null;
        try {
          durationMs = await probeDuration(await platform.media.getTrackUrl(byName.get(track.name).id));
        } catch {
          durationMs = null;
        }
        if (durationMs) {
          update(pl.setTrackDuration(settings, track.name, durationMs), { save: false });
          found = true;
        }
      }
      if (found) persist();
    } finally {
      probing = false;
    }
  }

  const needsTags = (track) => (!track.tags || outdatedTags.has(track.name))
    && canHaveTags(track.name) && byName.has(track.name) && !unreadableTags.has(track.name);

  /** Interpret und Titel im Hintergrund lesen (7.2), eine Datei nach der anderen. */
  async function readMissingTags() {
    if (!readTags || readingTags) return;
    readingTags = true;
    const pending = new Map();
    let found = false;
    const apply = () => {
      const next = pl.setTrackTags(settings, pending);
      found ||= next !== settings;
      pending.clear();
      update(next, { save: false });
    };
    try {
      let track;
      // Jedes Mal neu suchen: Playlist und Ordner können sich währenddessen ändern.
      while ((track = settings.tracks.find((entry) => needsTags(entry) && !pending.has(entry.name)))) {
        const { name } = track;
        try {
          pending.set(name, await readTags(await platform.media.getTrackUrl(byName.get(name).id)));
          outdatedTags.delete(name);
        } catch {
          unreadableTags.add(name);
        }
        if (pending.size >= TAG_BATCH_SIZE) apply();
      }
      apply();
      if (found) persist();
    } finally {
      readingTags = false;
    }
  }

  /** Angaben aus den Dateien im Hintergrund ergänzen. */
  function completeTrackInfo() {
    probeDurations();
    readMissingTags();
  }

  /** Dateien können sich geändert haben: Angaben erneut lesen. */
  function rereadTags() {
    unreadableTags.clear();
    for (const name of pl.trackNames(settings)) outdatedTags.add(name);
  }

  function finishStopped() {
    status = MusicStatus.STOPPED;
    current = null;
    changed();
  }

  /** Startet einen Titel; bei Fehler wird er als nicht abspielbar gemerkt. */
  async function startTrack(name, { preview = false } = {}) {
    const token = ++playToken;
    current = { name, preview };
    status = MusicStatus.PLAYING;
    changed();
    try {
      const url = await platform.media.getTrackUrl(byName.get(name).id);
      if (token !== playToken) return true;
      await player.start(url);
      if (token === playToken) current = { ...current, started: true };
      return true;
    } catch (error) {
      if (token !== playToken || error?.name === 'AbortError') return true;
      failed.add(name);
      onWarning(`Titel „${trackLabel(name)}“ kann nicht abgespielt werden und wird übersprungen.`, 'music-track');
      return false;
    }
  }

  /** Nächsten Titel der Playlist starten; überspringt nicht abspielbare. */
  async function startNext({ startAgain }) {
    for (let attempt = 0; attempt <= settings.tracks.length; attempt += 1) {
      const result = pl.advance(settings, isAvailable, random, { startAgain });
      if (!result.name) {
        player.stop();
        finishStopped();
        return startAgain ? hint('Keine abspielbaren Titel in der Playlist') : ok();
      }
      update(result.settings);
      if (await startTrack(result.name)) return ok();
    }
    player.stop();
    finishStopped();
    return hint('Keine abspielbaren Titel in der Playlist');
  }

  async function handleEnded() {
    if (!current || current.preview || !allowed) {
      await player.stop();
      finishStopped();
      return;
    }
    await startNext({ startAgain: false });
  }

  const controller = {
    /** Gespeicherte Einstellung und Musikordner laden (beim Programmstart). */
    async load() {
      try {
        settings = pl.normalizeMusicSettings(await platform.settings.get(pl.MUSIC_SETTINGS_KEY));
      } catch {
        settings = pl.defaultMusicSettings();
      }
      player.setVolume(settings.volume);
      try {
        folder = await platform.media.getMusicFolder();
      } catch {
        folder = null;
      }
      await refreshTracks();
      refreshUpcoming();
      completeTrackInfo();
    },

    /** Musikordner wählen bzw. wechseln (7.1). @returns {Promise<boolean>} gewählt */
    async chooseFolder() {
      const result = await platform.media.chooseMusicFolder();
      if (result.status !== 'ok') return false;
      folder = result.folder;
      failed.clear();
      rereadTags();
      await refreshTracks();
      refreshUpcoming();
      completeTrackInfo();
      return true;
    },

    /** Ordner neu einlesen (z. B. nach dem Einstecken eines USB-Sticks). */
    async reloadFolder() {
      failed.clear();
      rereadTags();
      await refreshTracks();
      refreshUpcoming();
      readMissingTags();
    },

    /** Musik erlaubt? Sonst wird ausgeblendet und gestoppt (7, 7.3). */
    setAllowed(on) {
      const next = Boolean(on);
      if (next === allowed) return;
      allowed = next;
      if (!allowed && status !== MusicStatus.STOPPED) controller.stop();
      changed();
    },

    /** Sofort stoppen, z. B. wenn die App in den Hintergrund geht (Android, 9.2). */
    stopImmediately() {
      if (status === MusicStatus.STOPPED) return;
      playToken += 1;
      player.stop();
      finishStopped();
    },

    // ------------------------------------------------------------- Wiedergabe

    async play() {
      if (!allowed) return hint(MUSIC_NOT_ALLOWED_HINT);
      if (status === MusicStatus.PLAYING) return ok();
      if (status === MusicStatus.PAUSED && current) {
        try {
          await player.resume();
          status = MusicStatus.PLAYING;
          changed();
          return ok();
        } catch {
          // Fortsetzen nicht möglich: mit dem nächsten Titel weiter
        }
      }
      if (settings.tracks.length === 0) return hint('Die Playlist ist leer – Titel in der Ansicht „Musik“ hinzufügen');
      return startNext({ startAgain: true });
    },

    pause() {
      if (status !== MusicStatus.PLAYING) return;
      player.pause();
      status = MusicStatus.PAUSED;
      changed();
    },

    /** Stopp blendet aus (7.3); der nächste Start beginnt mit dem nächsten Titel. */
    async stop() {
      if (status === MusicStatus.STOPPED) return;
      const fadeMs = status === MusicStatus.PLAYING ? settings.fadeMs : 0;
      const token = ++playToken;
      status = MusicStatus.STOPPING;
      changed();
      await player.stop({ fadeMs });
      if (token === playToken) finishStopped();
    },

    async next() {
      if (!allowed) return hint(MUSIC_NOT_ALLOWED_HINT);
      if (settings.tracks.length === 0) return hint('Die Playlist ist leer');
      const result = await startNext({ startAgain: settings.repeat });
      return status === MusicStatus.STOPPED && result.ok ? hint('Ende der Playlist erreicht') : result;
    },

    async previous() {
      if (!allowed) return hint(MUSIC_NOT_ALLOWED_HINT);
      if (current && !current.preview && player.positionMs > 3000) {
        player.restartTrack();
        return ok();
      }
      const result = pl.previous(settings, isAvailable, random);
      if (!result.name) return hint('Kein vorheriger Titel');
      update(result.settings);
      await startTrack(result.name);
      return ok();
    },

    /** Titel aus dem Musikordner vorhören (7.1) – nur, wenn Musik erlaubt ist. */
    async preview(name) {
      if (!allowed) return hint(MUSIC_NOT_ALLOWED_HINT);
      if (!isAvailable(name)) return hint('Titel nicht abspielbar');
      await startTrack(name, { preview: true });
      return ok();
    },

    /** „Von vorn beginnen“: Position und Zufallsreihenfolge zurücksetzen (7.3). */
    restartFromBeginning() {
      update(pl.ensureUpcoming(pl.resetRound(settings), isAvailable, random));
    },

    toggleShuffle() {
      update(pl.setShuffle(settings, !settings.shuffle, isAvailable, random));
    },

    toggleRepeat() {
      update(pl.ensureUpcoming({ ...settings, repeat: !settings.repeat }, isAvailable, random));
    },

    /** @param {{ save?: boolean }} [options] save: false während der Regler gezogen wird */
    setVolume(value, { save = true } = {}) {
      const volume = Math.min(1, Math.max(0, value));
      player.setVolume(volume);
      update({ ...settings, volume }, { save });
    },

    setFadeMs(fadeMs) {
      update(pl.normalizeMusicSettings({ ...settings, fadeMs }));
    },

    // ------------------------------------------------------------- Playlist

    addTracks(names) {
      update(pl.addTracks(settings, names));
      refreshUpcoming();
      completeTrackInfo();
    },

    addAllTracks() {
      controller.addTracks(tracks.map((track) => track.name));
    },

    removeTrack(index) {
      update(pl.removeTrack(settings, index));
      refreshUpcoming();
    },

    moveTrack(from, to) {
      update(pl.moveTrack(settings, from, to));
      refreshUpcoming();
    },

    clearPlaylist() {
      update(pl.clearTracks(settings));
    },

    /** Playlist als Datei exportieren (7.2). */
    async exportPlaylist() {
      return platform.media.exportPlaylist(pl.exportPlaylist(settings));
    },

    /**
     * Playlist-Datei lesen und den Titeln im Musikordner zuordnen. Ersetzt wird
     * erst nach Bestätigung mit `applyImport`.
     * @returns {Promise<null | { ok: true, names: string[], missing: string[] } | { ok: false, error: string }>}
     */
    async readImport() {
      const result = await platform.media.importPlaylist();
      if (result.status !== 'ok') return null;
      return pl.parsePlaylistImport(result.content, byName.keys());
    },

    applyImport(names) {
      update(pl.ensureUpcoming(pl.replaceTracks(settings, names), isAvailable, random));
      completeTrackInfo();
    },

    // ------------------------------------------------------------- Rückmeldungen des Players

    /** Titel zu Ende: nächster Titel, solange Musik erlaubt ist (7.3). */
    handlePlayerEnded() {
      return handleEnded();
    },

    /** Abspielfehler mitten im Titel (z. B. Datei entfernt): überspringen. */
    handlePlayerError() {
      // Fehler beim Start behandelt startTrack selbst.
      if (!current?.started) return undefined;
      failed.add(current.name);
      onWarning(`Titel „${trackLabel(current.name)}“ kann nicht abgespielt werden und wird übersprungen.`, 'music-track');
      current = { ...current, started: false };
      return handleEnded();
    },

    handlePlayerDuration(durationMs) {
      if (current && !current.preview) update(pl.setTrackDuration(settings, current.name, durationMs));
    },

    // ------------------------------------------------------------- Lesen

    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    get version() {
      return version;
    },

    /** Spielzeit und Dauer des laufenden Titels (für die Anzeige pro Bild). */
    progress() {
      return current ? { positionMs: player.positionMs, durationMs: player.durationMs } : null;
    },

    /** Unveränderliche Sicht für die Oberfläche; neu berechnet nur nach Änderungen. */
    view() {
      if (cachedView) return cachedView;
      const inPlaylist = new Set(pl.trackNames(settings));
      const played = new Set(settings.round.played);
      const upcoming = pl.upcomingTrack(settings, isAvailable);
      const tagsByName = new Map(settings.tracks.map((track) => [track.name, track.tags]));
      const playlistLabel = (name) => trackLabel(name, tagsByName.get(name));
      cachedView = Object.freeze({
        version,
        folder,
        folderProblem,
        allowed,
        status,
        current: current ? { name: current.name, label: playlistLabel(current.name), preview: current.preview } : null,
        upcoming: upcoming ? { name: upcoming, label: playlistLabel(upcoming) } : null,
        shuffle: settings.shuffle,
        repeat: settings.repeat,
        volume: settings.volume,
        fadeMs: settings.fadeMs,
        summary: pl.playlistSummary(settings),
        folderTracks: tracks.map((track) => ({
          name: track.name, label: trackLabel(track.name), inPlaylist: inPlaylist.has(track.name),
        })),
        playlist: settings.tracks.map((track) => ({
          name: track.name,
          label: trackLabel(track.name, track.tags),
          durationMs: track.durationMs ?? null,
          missing: !byName.has(track.name),
          failed: failed.has(track.name),
          played: played.has(track.name),
          current: current?.name === track.name && !current.preview,
        })),
      });
      return cachedView;
    },
  };

  return controller;
}
