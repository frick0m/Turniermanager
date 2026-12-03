import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { describeStart, describeStartTimes, isPortable } from '../../electron/startDiagnostics.js';

const versions = { electron: '45.5.0', chrome: '142.0.0.0', node: '24.22.0' };
const system = { platform: 'win32', release: '10.0.26200', arch: 'x64' };

describe('Startdiagnose im technischen Protokoll (11.5 Nr. 16)', () => {
  it('nennt Versionen, Art des Builds und System', () => {
    assert.equal(
      describeStart({ appVersion: '0.2.0', versions, packaged: true, portable: true, system }),
      'Start, Version 0.2.0, Electron 45.5.0, Chromium 142.0.0.0, Node 24.22.0, gebaut, portable EXE, System win32 10.0.26200 x64',
    );
  });

  it('unterscheidet portable EXE, entpackten Build und Entwicklung', () => {
    const kind = (packaged, portable) => describeStart({ appVersion: '0.2.0', versions, packaged, portable, system });
    assert.match(kind(true, true), /, gebaut, portable EXE,/);
    assert.match(kind(true, false), /, gebaut, entpackt,/);
    assert.match(kind(false, false), /, Entwicklung,/);
  });

  it('erkennt die portable EXE an der Umgebungsvariable ihres Starters', () => {
    assert.equal(isPortable({ PORTABLE_EXECUTABLE_DIR: 'D:\\Turnier' }), true);
    assert.equal(isPortable({}), false);
    assert.equal(isPortable({ PORTABLE_EXECUTABLE_DIR: '' }), false);
  });

  it('gibt die Startzeiten in ganzen Millisekunden an', () => {
    assert.equal(
      describeStartTimes({ readyMs: 412.6, windowMs: 498.2 }),
      'Startzeiten ab Prozessstart: App bereit nach 413 ms, Fenster angelegt nach 498 ms',
    );
  });
});
