// Vertragstest der Electron-Implementierung mit nachgebildeter Preload-Brücke.
// Die echte Brücke wird im Electron-Smoke-Test geprüft (test/electron-smoke.js),
// die echte Plandatei-Ablage in test/electron/planStore.test.js.

import { it } from 'node:test';
import assert from 'node:assert/strict';

import { createElectronPlatform, watchAudioOutputs } from '../../web/platform/electron.js';
import { createMemoryPlatform } from '../../web/platform/memory.js';
import { PlatformError } from '../../web/platform/contract.js';
import { defineContractTests } from './contract.js';
import { createFakeBridge } from './bridgeFake.js';

function createSubject() {
  const interim = createMemoryPlatform({ platformName: 'electron' });
  // Pläne liegen hinter der Brücke; für den Test genügt dort eine Speicher-Ablage.
  const planBackend = createMemoryPlatform();
  const bridge = createFakeBridge(planBackend.plans, planBackend.media, planBackend);
  const mediaDevices = new EventTarget();
  const platform = createElectronPlatform(bridge, { interim, mediaDevices });
  return {
    platform,
    bridge,
    controls: {
      pickFile: (name, content) => {
        planBackend.simulate.pickFile(name, content);
        interim.simulate.pickFile(name, content);
      },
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

it('electron: Fehler-Umschläge werden wieder zu PlatformError', async () => {
  const { platform } = createSubject();
  await assert.rejects(platform.plans.read('fehlt'), (error) => error instanceof PlatformError && error.code === 'NOT_FOUND');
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
  const platform = createElectronPlatform(createFakeBridge(createMemoryPlatform().plans), { mediaDevices: undefined });
  const unsubscribe = platform.system.onAudioOutputChange(() => {});
  assert.equal(typeof unsubscribe, 'function');
  unsubscribe();
});

it('electron: Gerätewechsel nur bei Änderungen der Audio-Ausgänge (auch Standard-Ausgang), nicht bei Mikrofonen', async () => {
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
  let devices = [
    { kind: 'audiooutput', deviceId: 'default', groupId: 'g1', label: 'Standard – Lautsprecher' },
    { kind: 'audiooutput', deviceId: 'a', groupId: 'g1', label: 'Lautsprecher' },
    { kind: 'audioinput', deviceId: 'm', groupId: 'g3', label: 'Mikrofon' },
  ];
  const mediaDevices = new EventTarget();
  mediaDevices.enumerateDevices = async () => devices;
  let count = 0;
  watchAudioOutputs(mediaDevices, () => { count += 1; });
  await settle();

  devices = [...devices, { kind: 'audioinput', deviceId: 'm2', groupId: 'g4', label: 'Headset-Mikrofon' }];
  mediaDevices.dispatchEvent(new Event('devicechange'));
  await settle();
  assert.equal(count, 0, 'neues Mikrofon ist kein Ausgabewechsel');

  devices = devices.filter((d) => d.deviceId !== 'a');
  mediaDevices.dispatchEvent(new Event('devicechange'));
  await settle();
  assert.equal(count, 1, 'Ausgang entfernt (Kabel gezogen)');

  devices = devices.map((d) => (d.deviceId === 'default' ? { ...d, groupId: 'g2', label: 'Standard – Kopfhörer' } : d));
  mediaDevices.dispatchEvent(new Event('devicechange'));
  await settle();
  assert.equal(count, 2, 'anderer Standard-Ausgang');
});
