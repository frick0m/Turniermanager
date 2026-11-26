import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { createEffectRunner } from '../../web/runtime/effects.js';

const flush = () => new Promise((resolve) => setImmediate(resolve));

describe('Effekt-Schicht (11.5 Nr. 5)', () => {
  describe('Ereignis-Effekte', () => {
    it('führen jeden Schlüssel genau einmal aus', () => {
      const played = [];
      const runner = createEffectRunner({ handlers: { playSignal: (p) => played.push(p.sound) } });
      const effect = { type: 'playSignal', key: 'run-1:mark-23:00', payload: { sound: 'buzzer' } };
      runner.run([effect], {});
      runner.run([effect], {});
      runner.run([{ ...effect, key: 'run-1:mark-22:00' }], {});
      assert.deepEqual(played, ['buzzer', 'buzzer']);
    });

    it('sind voneinander isoliert: ein Fehler stoppt die übrigen Effekte nicht', () => {
      const errors = [];
      const done = [];
      const runner = createEffectRunner({
        handlers: {
          broken: () => { throw new Error('kaputt'); },
          ok: () => done.push('ok'),
        },
        onError: (e) => errors.push(`${e.source}:${e.name}:${e.error.message}`),
      });
      runner.run([{ type: 'broken', key: 'a' }, { type: 'ok', key: 'b' }], {});
      assert.deepEqual(done, ['ok']);
      assert.deepEqual(errors, ['edge:broken:kaputt']);
    });

    it('melden abgelehnte Promises als Fehler', async () => {
      const errors = [];
      const runner = createEffectRunner({
        handlers: { async: () => Promise.reject(new Error('später kaputt')) },
        onError: (e) => errors.push(e.error.message),
      });
      runner.run([{ type: 'async', key: 'a' }], {});
      await flush();
      assert.deepEqual(errors, ['später kaputt']);
    });

    it('melden fehlende Handler als Fehler', () => {
      const errors = [];
      const runner = createEffectRunner({ onError: (e) => errors.push(e.name) });
      runner.run([{ type: 'unbekannt', key: 'a' }], {});
      assert.deepEqual(errors, ['unbekannt']);
    });

    it('ein Fehler in onError selbst bricht nichts ab', () => {
      const runner = createEffectRunner({
        handlers: { broken: () => { throw new Error('x'); } },
        onError: () => { throw new Error('auch kaputt'); },
      });
      assert.doesNotThrow(() => runner.run([{ type: 'broken', key: 'a' }], {}));
    });
  });

  describe('Zustands-Effekte', () => {
    it('werden nur bei Änderung des Soll-Werts angewendet', () => {
      const applied = [];
      const runner = createEffectRunner({ levels: { keepAwake: (on) => applied.push(on) } });
      runner.run([], { keepAwake: false });
      runner.run([], { keepAwake: false });
      runner.run([], { keepAwake: true });
      runner.run([], { keepAwake: true });
      runner.run([], { keepAwake: false });
      assert.deepEqual(applied, [false, true, false]);
    });

    it('werden nach einem Fehler erneut versucht, der Fehler aber nur einmal gemeldet', () => {
      let attempts = 0;
      const errors = [];
      const runner = createEffectRunner({
        levels: {
          keepAwake: () => {
            attempts += 1;
            if (attempts < 3) throw new Error('noch nicht');
          },
        },
        onError: (e) => errors.push(e.name),
      });
      runner.run([], { keepAwake: true });
      runner.run([], { keepAwake: true });
      runner.run([], { keepAwake: true });
      runner.run([], { keepAwake: true });
      assert.equal(attempts, 3);
      assert.deepEqual(errors, ['keepAwake']);
    });

    it('starten einen laufenden asynchronen Abgleich nicht erneut', async () => {
      let calls = 0;
      let resolve;
      const runner = createEffectRunner({
        levels: { keepAwake: () => { calls += 1; return new Promise((r) => { resolve = r; }); } },
      });
      runner.run([], { keepAwake: true });
      runner.run([], { keepAwake: true });
      assert.equal(calls, 1);
      resolve();
      await flush();
      runner.run([], { keepAwake: true });
      assert.equal(calls, 1);
    });

    it('versuchen es nach einem asynchronen Fehler erneut', async () => {
      let calls = 0;
      const errors = [];
      const runner = createEffectRunner({
        levels: { keepAwake: () => { calls += 1; return Promise.reject(new Error('nein')); } },
        onError: (e) => errors.push(e.error.message),
      });
      runner.run([], { keepAwake: true });
      await flush();
      runner.run([], { keepAwake: true });
      await flush();
      assert.equal(calls, 2);
      assert.deepEqual(errors, ['nein']);
    });

    it('ignorieren Soll-Werte ohne Anwendungsfunktion', () => {
      const runner = createEffectRunner({});
      assert.doesNotThrow(() => runner.run([], { unbekannt: true }));
    });
  });
});
