// Hinweis bei zu alter WebView unter Android (Doc/Android.md, Entscheidung 3):
// Einstellung und Seite müssen zusammenpassen, sonst bliebe der Bildschirm leer.

import { it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (file) => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');

it('Hinweisseite: vorhanden, nennt die Mindestversion und kommt ohne Skript aus', () => {
  const config = JSON.parse(read('capacitor.config.json'));
  const page = read(`web/${config.server.errorPath}`);
  assert.ok(page.includes(`Version ${config.android.minWebViewVersion} oder neuer`));
  assert.ok(!/<script/i.test(page));
  const [, stylesheet] = /rel="stylesheet" href="([^"]+)"/.exec(page);
  assert.ok(!/var\(|min\(|clamp\(|cq/.test(read(`web/${stylesheet}`)));
});
