// Vertragstest der Electron-Implementierung mit nachgebildeter Preload-Brücke.
// Die echte Brücke wird im Electron-Smoke-Test geprüft (test/electron-smoke.js).

import { it } from 'node:test';
import assert from 'node:assert/strict';

import { createElectronPlatform } from '../../web/platform/electron.js';
import { createMemoryPlatform } from '../../web/platform/memory.js';
import { defineContractTests } from './contract.js';

function createFakeBridge() {
  const lifecycleListeners = new Set();
  const calls = [];
  return {
    calls,
    emitLifecycle(event) {
      for (const listener of lifecycleListeners) listener(event);
    },
    system: {
      getInfo: async () => ({ appVersion: '1.2.3', platform: 'electron' }),
      logError: async (entry) => { calls.push(['logError', entry]); },
      setKeepAwake: async (on) => { calls.push(['setKeepAwake', on]); },
      onLifecycle(callback) {
        lifecycleListeners.add(callback);
        return () => lifecycleListeners.delete(callback);
      },
    },
  };
}

function createSubject() {
  const bridge = createFakeBridge();
  const interim = createMemoryPlatform({ platformName: 'electron' });
  const mediaDevices = new EventTarget();
  const platform = createElectronPlatform(bridge, { interim, mediaDevices });
  return {
    platform,
    bridge,
    controls: {
      pickFile: (name, content) => interim.simulate.pickFile(name, content),
      pickMusicFolder: (name, tracks) => interim.simulate.pickMusicFolder(name, tracks),
      makeMusicFolderUnavailable: () => interim.simulate.makeMusicFolderUnavailable(),
      emitLifecycle: (event) => bridge.emitLifecycle(event),
      emitAudioOutputChange: () => mediaDevices.dispatchEvent(new Event('devicechange')),
    },
  };
}

defineContractTests('electron', createSubject);

it('electron: Systemfunktionen gehen über die Preload-Brücke', async () => {
  const { platform, bridge } = createSubject();
  assert.deepEqual(await platform.system.getInfo(), { appVersion: '1.2.3', platform: 'electron' });
  await platform.system.setKeepAwake(1);
  await platform.system.logError({ source: 'test', message: 'x' });
  assert.deepEqual(bridge.calls, [
    ['setKeepAwake', true],
    ['logError', { source: 'test', message: 'x' }],
  ]);
});

it('electron: unbekannte Lebenszyklus-Ereignisse aus dem Hauptprozess werden ignoriert', () => {
  const { platform, bridge } = createSubject();
  const received = [];
  platform.system.onLifecycle((event) => received.push(event));
  bridge.emitLifecycle('unsinn');
  bridge.emitLifecycle('suspend');
  assert.deepEqual(received, ['suspend']);
});

it('electron: ohne mediaDevices gibt es keine Gerätewechsel-Meldung, aber keinen Fehler', () => {
  const platform = createElectronPlatform(createFakeBridge(), { mediaDevices: undefined });
  const unsubscribe = platform.system.onAudioOutputChange(() => {});
  assert.equal(typeof unsubscribe, 'function');
  unsubscribe();
});
