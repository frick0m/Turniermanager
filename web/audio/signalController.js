// Verbindet Geräteeinstellungen, Plattform und Signal-Player (Spezifikation 5.8):
// lädt die Einstellungen, rendert die eingebauten Klänge, dekodiert eigene
// Tondateien und fällt bei nicht lesbaren Dateien auf den Standardton zurück.
// Dazu Signal-Vorlauf und Latenztest (Doc/Teil5.md, Paket 5).

import { DEFAULT_SOUND_IDS, LATENCY_CLICK_ID, renderBuiltinSound } from './sounds.js';
import { createLatencyTest } from './latencyTest.js';
import {
  SIGNAL_KINDS, SIGNAL_SETTINGS_KEY, defaultSignalSettings, normalizeLeadMs, normalizeSignalSettings, sameSoundForBoth,
} from '../runtime/signalSettings.js';
import { UserFileKind } from '../platform/contract.js';

/**
 * @param {object} deps
 * @param {object} deps.platform
 * @param {ReturnType<import('./signalPlayer.js').createSignalPlayer>} deps.player
 * @param {(message: string, id?: string) => void} deps.onWarning
 * @param {(url: string) => Promise<Response>} [deps.fetchFn]
 * @param {(message: string) => void} [deps.onDiagnostic] technisches Protokoll
 * @param {Parameters<typeof createLatencyTest>[0]['timers']} [deps.timers]
 * @param {() => number} [deps.monoNow]
 */
export function createSignalController({
  platform, player, onWarning, fetchFn = (url) => fetch(url), onDiagnostic = () => {},
  timers = globalThis, monoNow = () => performance.now(),
}) {
  let settings = defaultSignalSettings();
  const builtinBuffers = new Map();
  // Schläge des Latenztests gehen an die jeweils angemeldete Anzeige.
  let beatListener = null;
  const latencyTest = createLatencyTest({
    player, timers, monoNow, onBeat: (beat) => beatListener?.(beat),
  });

  const diag = (message) => {
    try {
      onDiagnostic(message);
    } catch {
      // Diagnose darf nie stören
    }
  };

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
    player.setLead(settings.leadMs);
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
      const previousLeadMs = settings.leadMs;
      settings = normalizeSignalSettings({ ...settings, ...changes });
      if (settings.leadMs !== previousLeadMs) diag(`Signal-Vorlauf ${previousLeadMs} → ${settings.leadMs} ms`);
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

    /**
     * Vorlauf nur vorläufig setzen (Latenztest), ohne zu speichern; begrenzt (E12).
     * @returns {number} der gültige Wert
     */
    previewLead(ms) {
      const leadMs = normalizeLeadMs(ms);
      player.setLead(leadMs);
      return leadMs;
    },

    /** Vorläufigen Vorlauf verwerfen: gespeicherten Wert wieder anwenden. */
    revertLead() {
      player.setLead(settings.leadMs);
    },

    get latencyTestRunning() {
      return latencyTest.running;
    },

    /**
     * Latenztest starten bzw. mit anderem Ton neu starten (E10, E11).
     * @param {string} sound LatencyTestSound
     * @param {(beat: { count: number, atMono: number }) => void} onBeat
     */
    async startLatencyTest(sound, onBeat) {
      // Einmal gerendert und zwischengespeichert; erneutes Setzen ist billig.
      player.setBuffer(LATENCY_CLICK_ID, await builtinBuffer(LATENCY_CLICK_ID));
      beatListener = onBeat;
      latencyTest.start(sound);
      diag(`Latenztest gestartet (${sound}), Vorlauf ${player.leadMs} ms`);
    },

    stopLatencyTest() {
      if (!latencyTest.running) return;
      latencyTest.stop();
      beatListener = null;
      diag(`Latenztest beendet, Vorlauf ${player.leadMs} ms`);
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
