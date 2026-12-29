// Einstiegspunkt der Oberfläche. Einzige Stelle, an der die Implementierung
// der Plattformschnittstelle gewählt wird (Spezifikation 11.5 Nr. 11).

import {
  LifecycleEvent, PlatformErrorCode, assertImplementsContract,
} from './platform/contract.js';
import { createMemoryPlatform } from './platform/memory.js';
import { createElectronPlatform } from './platform/electron.js';
import { createCapacitorPlatform } from './platform/capacitor.js';
import { applySmallScreenViewport } from './platform/capacitorViewport.js';
import { EffectType, reduce } from './core/machine.js';
import { createInitialState } from './core/state.js';
import { SnapshotProblem, checkSnapshot } from './core/persistence.js';
import {
  gameClock, levelTargets, parseSignalTarget, snapshotFromOtherDay,
} from './core/queries.js';
import { EventType } from './core/events.js';
import { createMusicPlayer } from './audio/musicPlayer.js';
import { createSignalController } from './audio/signalController.js';
import { createSignalOutput } from './audio/signalOutput.js';
import { createSignalPlayer } from './audio/signalPlayer.js';
import { systemClock } from './runtime/clock.js';
import { createEffectRunner } from './runtime/effects.js';
import { createChecklist } from './runtime/checklist.js';
import { createLogo } from './runtime/logo.js';
import { createMusicController } from './runtime/musicController.js';
import { PersistenceProblem, createPersistence } from './runtime/persistence.js';
import { ensureSamplePlans } from './runtime/samplePlans.js';
import { createStore } from './runtime/store.js';
import { createTicker } from './runtime/ticker.js';
import { readTrackTags } from './runtime/trackTags.js';
import { mountApp } from './ui/app.js';

function selectPlatform() {
  if (window.tmBridge) return createElectronPlatform(window.tmBridge);
  if (window.Capacitor?.isNativePlatform?.()) return createCapacitorPlatform(window.Capacitor.Plugins);
  return createMemoryPlatform();
}

function logError(source, error) {
  const message = error instanceof Error ? error.message : String(error);
  platform.system.logError({ source, message, stack: error?.stack }).catch(() => {});
  return message;
}

const platform = assertImplementsContract(selectPlatform());

// Smartphones: vor dem Aufbau der Oberfläche auf die verkleinerte Darstellung umstellen (10).
if (window.Capacitor?.isNativePlatform?.()) applySmallScreenViewport(document, window.screen);

// Die Oberfläche entsteht nach dem Store; bis dahin landen Meldungen in der Konsole.
let showBanner = (message) => console.error(message);
let flashSignal = () => {};

// Diagnose ins technische Protokoll (11.5 Nr. 16), ohne Turnierinhalte.
const diagnostic = (source) => (message) => {
  platform.system.logError({ source, level: 'info', message }).catch(() => {});
};

// --- Signale (5.8, 11.5 Nr. 7)
const signalDiagnostic = diagnostic('signal');

// Der Musikplayer entsteht vor dem Controller; seine Rückmeldungen gehen danach an `music`.
let music = null;
const musicPlayer = createMusicPlayer({
  getContext: () => player.audioContext,
  onEnded: () => music?.handlePlayerEnded(),
  onError: (error) => music?.handlePlayerError(error),
  onDuration: (durationMs) => music?.handlePlayerDuration(durationMs),
});

const player = createSignalPlayer({
  createContext: () => new AudioContext({ latencyHint: 'interactive' }),
  onDiagnostic: signalDiagnostic,
  onProblem: () => showBanner(
    'Ton ist blockiert – Signale werden nur optisch angezeigt. Bitte einmal auf die Oberfläche tippen.',
    'audio-suspended',
  ),
  // Ducking (7.3): Musik für die Dauer jedes Signals leiser.
  onSound: ({ id, when, duration }) => musicPlayer.duck(id, when, duration),
  onSoundCancelled: (id) => musicPlayer.unduck(id),
});
const signals = createSignalController({
  platform, player, onWarning: (message, id) => showBanner(message, id), onDiagnostic: signalDiagnostic,
});
// Ton und optisches Doppel gemeinsam: vorausgeplante Signale blinken auf ihrer Marke,
// der Ton startet um den Signal-Vorlauf früher (Doc/Teil5.md, E8).
const signalOutput = createSignalOutput({ player, flash: (kind) => flashSignal(kind), onDiagnostic: signalDiagnostic });

// --- Musik (7)
/** Höchstens so lange auf die Dauer eines Titels warten (Anzeige der Gesamtdauer). */
const PROBE_TIMEOUT_MS = 8000;

/** Dauer eines Titels über die Metadaten ermitteln, ohne ihn abzuspielen. */
function probeDuration(url) {
  return new Promise((resolve) => {
    const audio = new Audio();
    const finish = (durationMs) => {
      clearTimeout(timer);
      audio.removeAttribute('src');
      audio.load();
      resolve(durationMs);
    };
    const timer = setTimeout(() => finish(null), PROBE_TIMEOUT_MS);
    audio.preload = 'metadata';
    audio.addEventListener('loadedmetadata', () => finish(Number.isFinite(audio.duration) ? audio.duration * 1000 : null), { once: true });
    audio.addEventListener('error', () => finish(null), { once: true });
    audio.src = url;
  });
}

music = createMusicController({
  platform,
  player: musicPlayer,
  onWarning: (message, id) => showBanner(message, id),
  probeDuration,
  readTags: readTrackTags,
});

const effects = createEffectRunner({
  handlers: {
    [EffectType.SIGNAL]: ({ kind, key }) => signalOutput.signal(kind, key),
  },
  levels: {
    keepAwake: (on) => platform.system.setKeepAwake(on),
    signal: (target) => signalOutput.schedule(parseSignalTarget(target)),
    // Musik nur in Pausenblöcken bzw. ohne Turnier; sonst ausblenden und stoppen (7).
    musicAllowed: (on) => music.setAllowed(on),
  },
  onError: ({ source, name, error }) => {
    const message = logError(`effect:${source}:${name}`, error);
    showBanner(`Fehler bei „${name}“: ${message}`);
  },
});

const store = createStore({
  reduce,
  initialState: createInitialState(),
  clock: systemClock,
  effects,
  levelTargets,
});

// Bedienaktionen ins technische Protokoll (ohne Plan- und Turnierinhalte),
// damit sich Abläufe rund um Signale nachvollziehen lassen.
const CONTENT_EVENTS = new Set([EventType.TOURNAMENT_LOAD, EventType.CORRECTION_APPLY, EventType.RUNTIME_RESTORE]);
const loggedStore = {
  ...store,
  dispatch(type, payload) {
    const state = store.dispatch(type, payload);
    const details = payload && !CONTENT_EVENTS.has(type) ? ` ${JSON.stringify(payload)}` : '';
    const clock = gameClock(state, performance.now());
    const timer = clock ? ` → ${clock.status} Restzeit=${(clock.remainingMs / 1000).toFixed(3)}s` : '';
    signalDiagnostic(`Aktion ${type}${details}${timer}`);
    return state;
  },
};

// Eigenes Logo (10.2) und Einsatz-Checkliste (10.3)
const logo = createLogo({ platform, onWarning: (message, id) => showBanner(message, id) });
const checklist = createChecklist({ platform, onWarning: (message, id) => showBanner(message, id) });

const ui = mountApp(document.getElementById('app'), {
  platform, store: loggedStore, clock: systemClock, signals, music, logo, checklist,
});
showBanner = ui.showBanner;
flashSignal = ui.flashSignal;

window.addEventListener('error', (event) => logError('ui', event.error ?? event.message));
window.addEventListener('unhandledrejection', (event) => logError('ui', event.reason));

// Audio-Kontext bei jeder Nutzeraktion und nach Rückkehr wieder aktivieren (11.5 Nr. 7).
const resumeAudio = () => player.resume().catch(() => {});
window.addEventListener('pointerdown', resumeAudio, true);
window.addEventListener('keydown', resumeAudio, true);
document.addEventListener('visibilitychange', () => { if (!document.hidden) resumeAudio(); });

// Kenndaten des Audio-Kontexts beim Start und nach jedem Gerätewechsel (Doc/Teil5.md Paket 3).
const audioDiagnostic = diagnostic('audio');
// Erst nach dem Umschalten des Audiosystems lesen, sonst ist die Ausgabelatenz noch die alte.
const AUDIO_SETTLE_MS = 1000;

// Wechsel oder Wegfall des Audio-Ausgabegeräts (5.8, 12).
platform.system.onAudioOutputChange(() => {
  showBanner(
    'Audio-Ausgabegerät wurde gewechselt oder entfernt – Verbindung zur Lautsprecheranlage und Signal-Vorlauf prüfen (Einstellungen → Latenztest). Signale werden weiterhin auch optisch angezeigt.',
    'audio-output',
  );
  setTimeout(() => audioDiagnostic(`Ausgabegerät gewechselt oder entfernt; ${player.describeAudio()}`), AUDIO_SETTLE_MS);
});

// Signaltöne vor dem ersten Takt bereitstellen, damit kein Signal ohne Klang geplant wird.
try {
  await signals.load();
  document.body.dataset.signalsReady = 'true';
} catch (error) {
  showBanner(`Signaltöne konnten nicht vorbereitet werden: ${logError('signals', error)}`);
}

// Musikeinstellungen und Musikordner laden; Fehler betreffen nur die Musik.
try {
  await music.load();
} catch (error) {
  showBanner(`Musik konnte nicht vorbereitet werden: ${logError('music', error)}`);
}
await logo.load();
// Vor dem ersten Bild laden: Ein wiederhergestelltes Turnier behält so seinen Haken-Stand.
await checklist.load();

createTicker(store).start();

try {
  await ensureSamplePlans(platform, (url) => fetch(url));
} catch (error) {
  showBanner(`Beispielplan konnte nicht bereitgestellt werden: ${logError('samplePlans', error)}`);
}
// --- Laufzeitstand speichern und wiederherstellen (9, 9.1, 12)
const PERSISTENCE_BANNER = 'persistence';
const persistence = createPersistence({
  store,
  runtime: platform.runtime,
  clock: systemClock,
  onProblem: ({ kind, error }) => {
    if (kind === PersistenceProblem.RECOVERED) {
      showBanner('Turnierstand wird wieder gespeichert.', PERSISTENCE_BANNER);
      return;
    }
    const message = logError('persistence', error);
    showBanner(kind === PersistenceProblem.BLOCKED
      ? `Turnierstand wird nicht gespeichert: ${message}`
      : `Turnierstand konnte nicht gespeichert werden (${message}). Der Timer läuft weiter, Speichern wird wiederholt.`,
    PERSISTENCE_BANNER);
  },
});

const NEWER_DATA_MESSAGE = 'Die gespeicherten Daten stammen von einer neueren Programmversion. Sie werden nicht verändert; dieses Turnier wird nicht gespeichert.';

/** Liest den gespeicherten Stand und stellt ihn wieder her. @returns {object|null} wiederhergestelltes Abbild */
async function restoreRuntime() {
  let stored;
  try {
    stored = await platform.runtime.load();
  } catch (error) {
    if (error?.code === PlatformErrorCode.NEWER_VERSION) {
      persistence.block();
      showBanner(NEWER_DATA_MESSAGE, PERSISTENCE_BANNER);
    } else if (error?.code === PlatformErrorCode.UNAVAILABLE) {
      persistence.block();
      showBanner(`Datenbank nicht verfügbar – der Turnierstand wird nicht gespeichert und kann nach einem Neustart nicht wiederhergestellt werden. (${logError('persistence', error)})`, PERSISTENCE_BANNER);
    } else {
      showBanner(`Gespeicherter Turnierstand konnte nicht gelesen werden: ${logError('persistence', error)}`, PERSISTENCE_BANNER);
    }
    return null;
  }
  if (!stored) return null;
  const checked = checkSnapshot(stored);
  if (!checked.ok) {
    if (checked.problem === SnapshotProblem.NEWER_VERSION) {
      persistence.block();
      showBanner(NEWER_DATA_MESSAGE, PERSISTENCE_BANNER);
    } else {
      logError('persistence', new Error('Gespeicherter Turnierstand ist ungültig'));
      showBanner('Gespeicherter Turnierstand ist unlesbar und wird beim nächsten Speichern ersetzt.', PERSISTENCE_BANNER);
    }
    return null;
  }
  try {
    loggedStore.dispatch(EventType.RUNTIME_RESTORE, { snapshot: checked.snapshot });
  } catch (error) {
    showBanner(`Turnierstand konnte nicht wiederhergestellt werden: ${logError('persistence', error)}`, PERSISTENCE_BANNER);
    return null;
  }
  return checked.snapshot;
}

const restored = await restoreRuntime();
persistence.start();

// Standby (9.2): laufenden Spieltimer pausieren und sofort speichern.
platform.system.onLifecycle((event) => {
  if (event === LifecycleEvent.SUSPEND || event === LifecycleEvent.BACKGROUND) {
    // Musik im Hintergrund bzw. Standby sofort stoppen (7.3).
    music.stopImmediately();
    ui.stopLatencyTest();
    loggedStore.dispatch(EventType.SYSTEM_SUSPEND, { background: event === LifecycleEvent.BACKGROUND });
    persistence.saveNow();
  } else if (event === LifecycleEvent.RESUME || event === LifecycleEvent.FOREGROUND) {
    loggedStore.dispatch(EventType.SYSTEM_RESUME);
  }
});

await ui.start();

// Startdiagnose: Anteil der Oberfläche an der Startzeit und Audio-Kenndaten.
diagnostic('app')(`Oberfläche bereit nach ${Math.round(performance.now())} ms ab Seitenaufruf`);
audioDiagnostic(player.describeAudio());

// Stand von einem anderen Kalendertag: „Neu beginnen“ oder „Fortsetzen“ (4.2, 9.1).
if (restored && snapshotFromOtherDay(restored, systemClock.now().wall)) {
  await ui.askAfterRestore(restored.savedAt);
}
