// Einstiegspunkt der Oberfläche. Einzige Stelle, an der die Implementierung
// der Plattformschnittstelle gewählt wird (Spezifikation 11.5 Nr. 11).

import { assertImplementsContract } from './platform/contract.js';
import { createMemoryPlatform } from './platform/memory.js';
import { createElectronPlatform } from './platform/electron.js';
import { reduce } from './core/machine.js';
import { createInitialState } from './core/state.js';
import { levelTargets } from './core/queries.js';
import { systemClock } from './runtime/clock.js';
import { createEffectRunner } from './runtime/effects.js';
import { createStore } from './runtime/store.js';
import { createTicker } from './runtime/ticker.js';
import { mountApp } from './ui/app.js';

function selectPlatform() {
  // Phase 6: Capacitor-Implementierung, erkennbar an window.Capacitor.
  if (window.tmBridge) return createElectronPlatform(window.tmBridge);
  return createMemoryPlatform();
}

const platform = assertImplementsContract(selectPlatform());
const ui = mountApp(document.getElementById('app'), { platform });

const effects = createEffectRunner({
  handlers: {},
  levels: {
    keepAwake: (on) => platform.system.setKeepAwake(on),
    // Phase 5: Musiksteuerung reagiert auf musicAllowed (7).
    musicAllowed: () => {},
  },
  onError: ({ source, name, error }) => {
    const message = error instanceof Error ? error.message : String(error);
    ui.showBanner(`Fehler bei „${name}“: ${message}`);
    platform.system.logError({ source: `effect:${source}:${name}`, message, stack: error?.stack })
      .catch(() => {});
  },
});

const store = createStore({
  reduce,
  initialState: createInitialState(),
  clock: systemClock,
  effects,
  levelTargets,
});

ui.connect(store);
createTicker(store).start();

window.addEventListener('error', (event) => {
  platform.system.logError({ source: 'ui', message: event.message, stack: event.error?.stack }).catch(() => {});
});
window.addEventListener('unhandledrejection', (event) => {
  const reason = event.reason;
  platform.system.logError({
    source: 'ui', message: reason?.message ?? String(reason), stack: reason?.stack,
  }).catch(() => {});
});
