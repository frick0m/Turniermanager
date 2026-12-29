// Verkleinerte Darstellung auf Smartphones (Spezifikation 10, Doc/Android.md, Entscheidung 11).

import { it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applySmallScreenViewport, scaledViewportWidth } from '../../web/platform/capacitorViewport.js';

function fakeDocument() {
  const attributes = { content: 'unverändert' };
  return {
    attributes,
    querySelector: (selector) => (selector === 'meta[name="viewport"]'
      ? { setAttribute: (name, value) => { attributes[name] = value; } }
      : null),
  };
}

it('Smartphone: Breite für 720 Pixel Höhe im Seitenverhältnis des Bildschirms, Ausrichtung egal', () => {
  assert.equal(scaledViewportWidth({ width: 832, height: 384 }), 1560);
  assert.equal(scaledViewportWidth({ width: 384, height: 832 }), 1560);
});

it('Tablet und genau 720 Pixel Höhe: keine Umstellung', () => {
  assert.equal(scaledViewportWidth({ width: 1280, height: 800 }), null);
  assert.equal(scaledViewportWidth({ width: 1280, height: 720 }), null);
});

it('unbrauchbare Bildschirmgröße: keine Umstellung', () => {
  assert.equal(scaledViewportWidth({ width: 0, height: 0 }), null);
});

it('Viewport der Seite wird nur auf kleinen Bildschirmen geändert', () => {
  const phone = fakeDocument();
  applySmallScreenViewport(phone, { width: 832, height: 384 });
  assert.equal(phone.attributes.content, 'width=1560');

  const tablet = fakeDocument();
  applySmallScreenViewport(tablet, { width: 1280, height: 800 });
  assert.equal(tablet.attributes.content, 'unverändert');
});

it('index.html enthält die Viewport-Angabe, die umgestellt wird', () => {
  const page = readFileSync(new URL('../../web/index.html', import.meta.url), 'utf8');
  assert.ok(page.includes('<meta name="viewport"'));
});
