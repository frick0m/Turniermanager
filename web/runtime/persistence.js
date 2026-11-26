// Speichern des Laufzeitstands (Spezifikation 9, 11.5 Nr. 9, 12).
//
// - Gespeichert wird bei jeder relevanten Zustandsänderung (Turnier geändert)
//   und bei laufendem Spieltimer mindestens einmal pro Sekunde.
// - Höchstens ein Schreibvorgang gleichzeitig; der neueste Stand gewinnt.
// - Ohne Turnier wird der gespeicherte Stand gelöscht (Zurücksetzen/Beenden, 4.10).
// - Fehler: Meldung (einmal), Timer läuft weiter, Speichern wird wiederholt.
//   Bei neuerer Programmversion oder fehlender Datenbank wird nicht geschrieben.

import { gameIsRunning, runtimeSnapshot } from '../core/queries.js';
import { PlatformErrorCode } from '../platform/contract.js';

export const SAVE_INTERVAL_MS = 1000;
export const RETRY_DELAY_MS = 2000;

export const PersistenceProblem = Object.freeze({
  /** Schreiben fehlgeschlagen, wird wiederholt. */
  FAILED: 'failed',
  /** Nach einem Fehler wieder erfolgreich gespeichert. */
  RECOVERED: 'recovered',
  /** Speichern dauerhaft gesperrt (neuere Daten, keine Datenbank). */
  BLOCKED: 'blocked',
});

const BLOCKING_CODES = new Set([PlatformErrorCode.NEWER_VERSION, PlatformErrorCode.UNAVAILABLE]);

/**
 * @param {object} deps
 * @param {{ getState(): object, subscribe(fn): Function }} deps.store
 * @param {{ save(snapshot): Promise, clear(): Promise }} deps.runtime Plattform-Thema `runtime`
 * @param {{ now(): { mono:number, wall:number } }} deps.clock
 * @param {(problem: { kind: string, error?: unknown }) => void} [deps.onProblem]
 * @param {{ setInterval, clearInterval, setTimeout, clearTimeout }} [deps.timers]
 */
export function createPersistence({ store, runtime, clock, onProblem = () => {}, timers = globalThis }) {
  let lastTournament = store.getState().tournament;
  let dirty = false;
  let writing = null;
  let failing = false;
  let blocked = false;
  let retryTimer = null;
  let interval = null;
  let unsubscribe = null;

  async function writeLoop() {
    while (dirty && !blocked) {
      dirty = false;
      const snapshot = runtimeSnapshot(store.getState(), clock.now());
      try {
        if (snapshot) await runtime.save(snapshot);
        else await runtime.clear();
        if (failing) {
          failing = false;
          onProblem({ kind: PersistenceProblem.RECOVERED });
        }
      } catch (error) {
        if (BLOCKING_CODES.has(error?.code)) {
          blocked = true;
          onProblem({ kind: PersistenceProblem.BLOCKED, error });
          return;
        }
        if (!failing) {
          failing = true;
          onProblem({ kind: PersistenceProblem.FAILED, error });
        }
        dirty = true;
        if (retryTimer === null) {
          retryTimer = timers.setTimeout(() => {
            retryTimer = null;
            flush();
          }, RETRY_DELAY_MS);
        }
        return;
      }
    }
  }

  function flush() {
    if (writing) return writing;
    writing = writeLoop().finally(() => {
      writing = null;
      // Während des letzten Schreibens angefallene Änderung sofort nachholen.
      if (dirty && !blocked && retryTimer === null) flush();
    });
    return writing;
  }

  /** Speichert so bald wie möglich; liefert ein Promise, das nach dem Schreiben erfüllt ist. */
  function request() {
    if (blocked) return Promise.resolve();
    dirty = true;
    return flush();
  }

  return {
    start() {
      if (unsubscribe) return;
      unsubscribe = store.subscribe((state) => {
        if (state.tournament === lastTournament) return;
        lastTournament = state.tournament;
        request();
      });
      interval = timers.setInterval(() => {
        if (gameIsRunning(store.getState())) request();
      }, SAVE_INTERVAL_MS);
    },

    stop() {
      unsubscribe?.();
      unsubscribe = null;
      if (interval !== null) timers.clearInterval(interval);
      if (retryTimer !== null) timers.clearTimeout(retryTimer);
      interval = null;
      retryTimer = null;
    },

    /** Sofort speichern (z. B. vor dem Standby, 9.2). */
    saveNow: request,

    /** Speichern sperren (z. B. wenn beim Laden neuere Daten gefunden wurden). */
    block() {
      blocked = true;
    },

    get blocked() {
      return blocked;
    },
  };
}
