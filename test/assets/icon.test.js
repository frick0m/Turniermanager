import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../../', import.meta.url);
const packageJson = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'));

describe('App-Symbol (10.2)', () => {
  it('PNG mit mindestens 512 × 512 px (Windows ≥ 256, Android 512)', () => {
    const png = readFileSync(new URL('web/assets/icon.png', root));
    assert.equal(png.toString('ascii', 1, 4), 'PNG');
    const width = png.readUInt32BE(16);
    const height = png.readUInt32BE(20);
    assert.ok(width >= 512 && height >= 512, `${width} × ${height}`);
  });

  it('Windows-Build nutzt das Symbol aus web/ (liegt in der files-Liste)', () => {
    assert.equal(packageJson.build.win.icon, 'web/assets/icon.png');
    assert.ok(packageJson.build.files.includes('web/**'));
    assert.ok(!packageJson.build.files.some((pattern) => /assets/i.test(pattern) && !pattern.startsWith('web/')), 'nie ASSETS/');
  });
});
