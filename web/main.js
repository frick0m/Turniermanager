// Einstiegspunkt der Oberfläche. Einzige Stelle, an der die Implementierung
// der Plattformschnittstelle gewählt wird (Spezifikation 11.5 Nr. 11).

import {
  LifecycleEvent, PlatformErrorCode, assertImplementsContract,
} from './platform/contract.js';
import { createMemoryPlatform } from './platform/memory.js';
import { createElectronPlatform } from './platform/electron.js';
import { EffectType, reduce } from './core/machine.js';
import { createInitialState } from './core/state.js';
import { SnapshotProblem, checkSnapshot } from './core/persistence.js';
import {
  gameClock, levelTargets, parseSignalTarget, snapshotFromOtherDay,
} from './core/queries.js';
import { EventType } from './core/events.js';
import { createSignalController } from './audio/signalController.js';
import { createSignalOutput } from './audio/signalOutput.js';
import { createSignalPlayer } from './audio/signalPlayer.js';
import { systemClock } from './runtime/clock.js';
import { createEffectRunner } from './runtime/effects.js';
import { PersistenceProblem, createPersistence } from './runtime/persistence.js';
import { ensureSamplePlans } from './runtime/samplePlans.js';
import { createStore } from './runtime/store.js';
import { createTicker } from './runtime/ticker.js';
import { mountApp } from './ui/app.js';

function selectPlatform() {
  // Phase 6: Capacitor-Implementierung, erkennbar an window.Capacitor.
  if (window.tmBridge) return createElectronPlatform(window.tmBridge);
  return createMemoryPlatform();
}

function logError(source, error) {
  const message = error instanceof Error ? error.message : String(error);
  platform.system.logError({ source, message, stack: error?.stack }).catch(() => {});
  return message;
}

const platform = assertImplementsContract(selectPlatform());

// Die Oberfläche entsteht nach dem Store; bis dahin landen Meldungen in der Konsole.
let showBanner = (message) => console.error(message);
let flashSignal = () => {};

// --- Signale (5.8, 11.5 Nr. 7)
// Diagnose der Signalausgabe ins technische Protokoll (11.5 Nr. 16), ohne Turnierinhalte.
const signalDiagnostic = (message) => {
  platform.system.logError({ source: 'signal', level: 'info', message }).catch(() => {});
};

const player = createSignalPlayer({
  createContext: () => new AudioContext({ latencyHint: 'interactive' }),
  onDiagnostic: signalDiagnostic,
  onProblem: () => showBanner(
    'Ton ist blockiert – Signale werden nur optisch angezeigt. Bitte einmal auf die Oberfläche tippen.',
    'audio-suspended',
  ),
});
const signals = createSignalController({ platform, player, onWarning: (message, id) => showBanner(message, id) });
// Ton und optisches Doppel gemeinsam: vorausgeplante Signale blinken zum Zeitpunkt des Tons.
const signalOutput = createSignalOutput({ player, flash: (kind) => flashSignal(kind), onDiagnostic: signalDiagnostic });

const effects = createEffectRunner({
  handlers: {
    [EffectType.SIGNAL]: ({ kind, key }) => signalOutput.signal(kind, key),
  },
  levels: {
    keepAwake: (on) => platform.system.setKeepAwake(on),
    signal: (target) => signalOutput.schedule(parseSignalTarget(target)),
    // Phase 5: Musiksteuerung reagiert auf musicAllowed (7).
    musicAllowed: () => {},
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

const ui = mountApp(document.getElementById('app'), { platform, store: loggedStore, clock: systemClock, signals });
showBanner = ui.showBanner;
flashSignal = ui.flashSignal;

window.addEventListener('error', (event) => logError('ui', event.error ?? event.message));
window.addEventListener('unhandledrejection', (event) => logError('ui', event.reason));

// Audio-Kontext bei jeder Nutzeraktion und nach Rückkehr wieder aktivieren (11.5 Nr. 7).
const resumeAudio = () => player.resume().catch(() => {});
window.addEventListener('pointerdown', resumeAudio, true);
window.addEventListener('keydown', resumeAudio, true);
document.addEventListener('visibilitychange', () => { if (!document.hidden) resumeAudio(); });

// Wechsel oder Wegfall des Audio-Ausgabegeräts (5.8, 12).
platform.system.onAudioOutputChange(() => showBanner(
  'Audio-Ausgabegerät wurde gewechselt oder entfernt – Verbindung zur Lautsprecheranlage prüfen. Signale werden weiterhin auch optisch angezeigt.',
  'audio-output',
));

// Signaltöne vor dem ersten Takt bereitstellen, damit kein Signal ohne Klang geplant wird.
try {
  await signals.load();
  document.body.dataset.signalsReady = 'true';
} catch (error) {
  showBanner(`Signaltöne konnten nicht vorbereitet werden: ${logError('signals', error)}`);
}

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
    loggedStore.dispatch(EventType.SYSTEM_SUSPEND);
    persistence.saveNow();
  } else if (event === LifecycleEvent.RESUME || event === LifecycleEvent.FOREGROUND) {
    loggedStore.dispatch(EventType.SYSTEM_RESUME);
  }
});

await ui.start();

// Stand von einem anderen Kalendertag: „Neu beginnen“ oder „Fortsetzen“ (4.2, 9.1).
if (restored && snapshotFromOtherDay(restored, systemClock.now().wall)) {
  await ui.askAfterRestore(restored.savedAt);
}
