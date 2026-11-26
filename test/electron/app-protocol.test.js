import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';

import { mimeTypeFor, resolveAppPath } from '../../electron/app-protocol.js';

const root = path.resolve('/srv/turniermanager/web');

describe('Protokoll app:// (11.2)', () => {
  it('bildet Pfade unterhalb von web/ ab', () => {
    assert.equal(resolveAppPath(root, 'app://local/index.html'), path.join(root, 'index.html'));
    assert.equal(resolveAppPath(root, 'app://local/core/machine.js'), path.join(root, 'core', 'machine.js'));
    assert.equal(resolveAppPath(root, 'app://local/'), path.join(root, 'index.html'));
    assert.equal(resolveAppPath(root, 'app://local/ui/styles.css?v=1#x'), path.join(root, 'ui', 'styles.css'));
  });

  it('dekodiert Leerzeichen und Umlaute', () => {
    assert.equal(resolveAppPath(root, 'app://local/assets/Beispiel%20Pl%C3%A4ne.json'),
      path.join(root, 'assets', 'Beispiel Pläne.json'));
  });

  it('verhindert das Verlassen von web/', () => {
    // Manche Varianten normalisiert schon der URL-Parser (dann bleibt der Pfad
    // in web/), andere lehnt die Pfadprüfung ab. Nie darf ein Pfad außerhalb entstehen.
    const attempts = [
      'app://local/../package.json',
      'app://local/%2e%2e/package.json',
      'app://local/..%2fpackage.json',
      'app://local/..%5cpackage.json',
      'app://local/ui/%2e%2e/%2e%2e/electron/main.js',
      'app://local/%2e%2e%5c%2e%2e%5cwindows%5cwin.ini',
    ];
    for (const attempt of attempts) {
      const resolved = resolveAppPath(root, attempt);
      if (resolved === null) continue;
      const relative = path.relative(root, resolved);
      assert.ok(!relative.startsWith('..') && !path.isAbsolute(relative), `${attempt} → ${resolved}`);
    }
    assert.equal(resolveAppPath(root, 'app://local/..%2fpackage.json'), null);
    assert.equal(resolveAppPath(root, 'app://local/..%5cpackage.json'), null);
  });

  it('lehnt fremde Hosts, fremde Schemata und kaputte URLs ab', () => {
    assert.equal(resolveAppPath(root, 'app://anderer/index.html'), null);
    assert.equal(resolveAppPath(root, 'file:///etc/passwd'), null);
    assert.equal(resolveAppPath(root, 'app://local/%E0%A4%A'), null);
    assert.equal(resolveAppPath(root, 'kein url'), null);
    assert.equal(resolveAppPath(root, 'app://local/a%00b'), null);
  });

  it('liefert passende MIME-Typen, damit ES-Module laden', () => {
    assert.equal(mimeTypeFor('x/main.js'), 'text/javascript; charset=utf-8');
    assert.equal(mimeTypeFor('x/index.HTML'), 'text/html; charset=utf-8');
    assert.equal(mimeTypeFor('x/unbekannt.xyz'), 'application/octet-stream');
  });
});
