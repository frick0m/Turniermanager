import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { createMemoryPlatform } from '../../web/platform/memory.js';
import { LOGO_SETTINGS_KEY, createLogo, normalizeLogoSetting } from '../../web/runtime/logo.js';

describe('Eigenes Logo (10.2)', () => {
  it('ohne Auswahl kein Logo', async () => {
    const logo = createLogo({ platform: createMemoryPlatform() });
    await logo.load();
    assert.equal(logo.url, null);
    assert.equal(logo.name, null);
  });

  it('gewähltes Bild wird übernommen, als Geräteeinstellung gespeichert und nach einem Neustart geladen', async () => {
    const platform = createMemoryPlatform();
    const logo = createLogo({ platform });
    await logo.load();
    platform.simulate.pickFile('verein.png', 'PNG');
    assert.equal(await logo.choose(), true);
    assert.match(logo.url, /^memory:\/\/files\/logo-/);
    assert.equal(logo.name, 'verein.png');
    assert.equal((await platform.settings.get(LOGO_SETTINGS_KEY)).name, 'verein.png');

    const again = createLogo({ platform });
    await again.load();
    assert.equal(again.url, logo.url);
  });

  it('abgebrochene Auswahl ändert nichts; Entfernen setzt zurück', async () => {
    const platform = createMemoryPlatform();
    const logo = createLogo({ platform });
    platform.simulate.pickFile('a.svg', '<svg/>');
    await logo.choose();
    assert.equal(await logo.choose(), false);
    assert.equal(logo.name, 'a.svg');
    await logo.remove();
    assert.equal(logo.url, null);
    assert.equal(await platform.settings.get(LOGO_SETTINGS_KEY), null);
  });

  it('fehlende Datei oder nicht darstellbares Bild: Hinweis, Kopfzeile ohne Logo', async () => {
    const platform = createMemoryPlatform();
    await platform.settings.set(LOGO_SETTINGS_KEY, { fileId: 'logo-weg.png', name: 'weg.png' });
    const warnings = [];
    const logo = createLogo({ platform, onWarning: (message) => warnings.push(message) });
    await logo.load();
    assert.equal(logo.url, null);
    assert.match(warnings[0], /nicht gefunden/);

    platform.simulate.pickFile('kaputt.png', 'xx');
    await logo.choose();
    const before = logo.version;
    logo.reportBroken();
    assert.equal(logo.url, null);
    assert.ok(logo.version > before);
    assert.match(warnings.at(-1), /kann nicht angezeigt werden/);
  });

  it('ungültige gespeicherte Werte gelten als „kein Logo“', () => {
    assert.equal(normalizeLogoSetting(null), null);
    assert.equal(normalizeLogoSetting({ fileId: 42 }), null);
    assert.equal(normalizeLogoSetting({ fileId: '' }), null);
    assert.deepEqual(normalizeLogoSetting({ fileId: 'logo-1', name: 7 }), { fileId: 'logo-1', name: '' });
  });
});
