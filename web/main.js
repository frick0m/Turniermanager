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

const effects = createEffectRunner({
  handlers: {},
  levels: {
    keepAwake: (on) => platform.system.setKeepAwake(on),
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

const ui = mountApp(document.getElementById('app'), { platform, store, clock: systemClock });
showBanner = ui.showBanner;

window.addEventListener('error', (event) => logError('ui', event.error ?? event.message));
window.addEventListener('unhandledrejection', (event) => logError('ui', event.reason));

createTicker(store).start();

try {
  await ensureSamplePlans(platform, (url) => fetch(url));
} catch (error) {
  showBanner(`Beispielplan konnte nicht bereitgestellt werden: ${logError('samplePlans', error)}`);
}
await ui.start();
