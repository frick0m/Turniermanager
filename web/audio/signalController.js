// Verbindet Geräteeinstellungen, Plattform und Signal-Player (Spezifikation 5.8):
// lädt die Einstellungen, rendert die eingebauten Klänge, dekodiert eigene
// Tondateien und fällt bei nicht lesbaren Dateien auf den Standardton zurück.

import { DEFAULT_SOUND_IDS, renderBuiltinSound } from './sounds.js';
import {
  SIGNAL_KINDS, SIGNAL_SETTINGS_KEY, defaultSignalSettings, normalizeSignalSettings, sameSoundForBoth,
} from '../runtime/signalSettings.js';
import { UserFileKind } from '../platform/contract.js';

/**
 * @param {object} deps
 * @param {object} deps.platform
 * @param {ReturnType<import('./signalPlayer.js').createSignalPlayer>} deps.player
 * @param {(message: string, id?: string) => void} deps.onWarning
 * @param {(url: string) => Promise<Response>} [deps.fetchFn]
 */
export function createSignalController({ platform, player, onWarning, fetchFn = (url) => fetch(url) }) {
  let settings = defaultSignalSettings();
  const builtinBuffers = new Map();

  async function builtinBuffer(id) {
    if (!builtinBuffers.has(id)) {
      builtinBuffers.set(id, renderBuiltinSound(id, { sampleRate: player.audioContext.sampleRate }));
    }
    return builtinBuffers.get(id);
  }

  async function bufferFor(kind, choice) {
    if (choice.type === 'builtin') return builtinBuffer(choice.id);
    try {
      const url = await platform.media.getUserFileUrl(choice.fileId);
      const response = await fetchFn(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await player.audioContext.decodeAudioData(await response.arrayBuffer());
    } catch {
      onWarning(`Signalton „${choice.name}“ ist nicht lesbar – der Standardton wird verwendet.`, `sound-${kind}`);
      return builtinBuffer(DEFAULT_SOUND_IDS[kind]);
    }
  }

  async function apply() {
    player.setVolume(settings.volume);
    const buffers = await Promise.all(SIGNAL_KINDS.map((kind) => bufferFor(kind, settings[kind])));
    SIGNAL_KINDS.forEach((kind, index) => player.setBuffer(kind, buffers[index]));
    if (sameSoundForBoth(settings)) {
      onWarning('Reihenwechsel und Endsignal haben denselben Ton – sie sollten unterscheidbar sein.', 'same-sound');
    }
  }

  return {
    get settings() {
      return structuredClone(settings);
    },

    async load() {
      try {
        settings = normalizeSignalSettings(await platform.settings.get(SIGNAL_SETTINGS_KEY));
      } catch {
        settings = defaultSignalSettings();
      }
      await apply();
    },

    async update(changes) {
      settings = normalizeSignalSettings({ ...settings, ...changes });
      try {
        await platform.settings.set(SIGNAL_SETTINGS_KEY, settings);
      } catch (error) {
        // Die Einstellung gilt trotzdem, nur nicht über das Schließen hinaus (12).
        onWarning(`Einstellung konnte nicht gespeichert werden und gilt nur bis zum Schließen: ${error.message}`, 'settings-save');
      }
      await apply();
    },

    test(kind) {
      return player.test(kind);
    },

    /** Eigene Tondatei wählen; sie wird ins App-Datenverzeichnis kopiert (5.8). */
    async chooseFile(kind) {
      const result = await platform.media.importUserFile(UserFileKind.SIGNAL);
      if (result.status !== 'ok') return false;
      await this.update({ [kind]: { type: 'file', fileId: result.file.id, name: result.file.name } });
      return true;
    },
  };
}
