import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  ALLOWED_PERMISSION_CHECKS, createPermissionPolicy, installPermissionPolicy,
} from '../../electron/permissions.js';

function createSubject() {
  const logged = [];
  const policy = createPermissionPolicy({ log: (message) => logged.push(message) });
  return { policy, logged };
}

describe('Berechtigungen der Oberfläche (11.2, secure by default)', () => {
  it('lehnt jede Anfrage ab und protokolliert sie', () => {
    const { policy, logged } = createSubject();
    assert.equal(policy.request('media', { mediaTypes: ['audio'] }), false);
    assert.equal(policy.request('notifications', {}), false);
    assert.equal(policy.request('geolocation'), false);
    assert.deepEqual(logged, [
      'Berechtigung abgelehnt: media (audio)',
      'Berechtigung abgelehnt: notifications',
      'Berechtigung abgelehnt: geolocation',
    ]);
  });

  it('erlaubt nur die Liste der Audio-Ausgänge (Warnung zum Ausgabegerät, 5.8)', () => {
    const { policy, logged } = createSubject();
    assert.deepEqual(ALLOWED_PERMISSION_CHECKS, ['speaker-selection']);
    assert.equal(policy.check('speaker-selection', {}), true);
    assert.equal(policy.check('media', { mediaType: 'audio' }), false);
    assert.equal(policy.check('media', { mediaType: 'video' }), false);
    assert.equal(policy.check('clipboard-read', {}), false);
    assert.deepEqual(logged, [
      'Berechtigungsprüfung abgelehnt: media (audio)',
      'Berechtigungsprüfung abgelehnt: media (video)',
      'Berechtigungsprüfung abgelehnt: clipboard-read',
    ]);
  });

  it('protokolliert jede abgelehnte Prüfung nur einmal', () => {
    const { policy, logged } = createSubject();
    for (let attempt = 0; attempt < 5; attempt += 1) policy.check('media', { mediaType: 'audio' });
    assert.deepEqual(logged, ['Berechtigungsprüfung abgelehnt: media (audio)']);
  });

  it('hängt Anfrage-, Prüf- und Geräte-Handler an die Sitzung', () => {
    const handlers = {};
    const session = {
      setPermissionRequestHandler(handler) { handlers.request = handler; },
      setPermissionCheckHandler(handler) { handlers.check = handler; },
      setDevicePermissionHandler(handler) { handlers.device = handler; },
    };
    const { policy } = createSubject();
    installPermissionPolicy(session, policy);

    let granted = null;
    handlers.request({}, 'media', (answer) => { granted = answer; }, { mediaTypes: ['audio'] });
    assert.equal(granted, false);
    assert.equal(handlers.check({}, 'speaker-selection', 'app://local', {}), true);
    assert.equal(handlers.check({}, 'media', 'app://local', { mediaType: 'audio' }), false);
    assert.equal(handlers.device({ deviceType: 'usb' }), false);
  });
});
