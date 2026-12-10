// Turnierablauf über den Zustandsautomaten mit simulierter Zeit (Spezifikation 4, 5.2, 5.3).

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { EventType as E } from '../../web/core/events.js';
import * as q from '../../web/core/queries.js';
import { BLOCK, MIN, SEC, createDriver, samplePlan } from '../helpers.js';

const { TimerStatus, BlockListStatus, PrimaryAction } = q;

const clock = (d) => q.gameClock(d.state, d.mono);
const statusOf = (d, index) => q.blockList(d.state)[index].status;

/** Lädt den Beispielplan und geht zu „Spiel 1“. */
function atGame1() {
  return createDriver().load().dispatch(E.BLOCK_NEXT);
}

/** Spiel 1 gestartet, 4 min gelaufen, dann per Sprung zu „Spiel 2“ verlassen (unterbrochen bei 20:00). */
function interruptedGame1() {
  const d = atGame1().dispatch(E.GAME_START).advance(4 * MIN);
  return d.dispatch(E.BLOCK_JUMP, { index: BLOCK.GAME_2 }).advance(11 * SEC);
}

describe('Plan laden (4.2)', () => {
  it('aktiviert den ersten Block; Turnierkopie und Wachhalten', () => {
    const d = createDriver().load();
    assert.equal(q.tournamentName(d.state), 'Beispielturnier');
    assert.equal(q.activeBlockInfo(d.state).id, 'prep');
    assert.equal(clock(d), null);
    const targets = q.levelTargets(d.state);
    assert.equal(targets.keepAwake, true);
    assert.equal(targets.musicAllowed, true);
    assert.match(targets.signal, /^end\|end:t\w+-r1:1\|\d+(\.\d+)?$/, 'Endsignal der Vorbereitung vorausgeplant');
  });

  it('die Turnierkopie ist unabhängig vom übergebenen Plan', () => {
    const plan = samplePlan();
    const d = createDriver().load(plan);
    plan.blocks[0].name = 'verändert';
    assert.equal(q.activeBlockInfo(d.state).name, 'Vorbereitung');
  });

  it('ein fehlerhafter Plan wird nicht geladen', () => {
    assert.throws(() => createDriver().load({ ...samplePlan(), name: '' }), /Fehlerhafter Plan/);
  });

  it('Turnier beenden: kein Turnier, Musik erlaubt, kein Wachhalten', () => {
    const d = createDriver().load().dispatch(E.TOURNAMENT_END);
    assert.equal(q.hasTournament(d.state), false);
    assert.deepEqual(q.levelTargets(d.state), { keepAwake: false, musicAllowed: true, signal: null });
  });
});

describe('Spielblöcke (4.4, 4.8)', () => {
  it('starten nie automatisch: nach „Nächster Block“ wartet das Spiel auf den Pfiff', () => {
    const d = atGame1().advance(30 * SEC);
    const c = clock(d);
    assert.equal(c.status, TimerStatus.STOPPED);
    assert.equal(c.remainingMs, 24 * MIN);
    assert.equal(c.durationMs, 24 * MIN);
    assert.equal(c.intervalSeconds, 60);
    assert.equal(q.levelTargets(d.state).musicAllowed, false);
  });

  it('Start, Pause, Weiter über die Leertasten-Funktion', () => {
    const d = atGame1();
    assert.equal(q.spaceAction(d.state, d.mono).action, PrimaryAction.START);
    d.dispatch(E.GAME_START).advance(10 * SEC);
    assert.equal(q.spaceAction(d.state, d.mono).action, PrimaryAction.PAUSE);
    assert.equal(clock(d).remainingMs, 24 * MIN - 10 * SEC);

    d.dispatch(E.GAME_PAUSE).advance(30 * SEC);
    assert.equal(q.spaceAction(d.state, d.mono).action, PrimaryAction.RESUME);
    assert.equal(clock(d).remainingMs, 24 * MIN - 10 * SEC);

    d.dispatch(E.GAME_RESUME).advance(5 * SEC);
    assert.equal(clock(d).remainingMs, 24 * MIN - 15 * SEC);
  });

  it('bei 00:00: finished, Block bleibt aktiv, kein Folgeblock', () => {
    const d = atGame1().dispatch(E.GAME_SET_DURATION, { durationMs: MIN }).dispatch(E.GAME_START).advance(MIN + 500);
    assert.equal(clock(d).status, TimerStatus.FINISHED);
    assert.equal(clock(d).remainingMs, 0);
    assert.equal(q.activeBlockInfo(d.state).index, BLOCK.GAME_1);
    const space = q.spaceAction(d.state, d.mono);
    assert.equal(space.action, PrimaryAction.NONE);
    assert.match(space.hint, /abgelaufen/);
  });

  it('Korrektur nach 00:00 auf einen positiven Wert → paused, erst „Weiter“ lässt laufen (4.11)', () => {
    const d = atGame1().dispatch(E.GAME_SET_DURATION, { durationMs: MIN }).dispatch(E.GAME_START).advance(MIN + 500);
    d.dispatch(E.REMAINING_ADJUST, { deltaMs: 10 * SEC }).advance(5 * SEC);
    assert.equal(clock(d).status, TimerStatus.PAUSED);
    assert.equal(clock(d).remainingMs, 10 * SEC);
  });

  it('Spieldauer und Reihenzeit nur im Status stopped änderbar; Spieldauer setzt die Restzeit zurück', () => {
    const d = atGame1();
    d.dispatch(E.REMAINING_ADJUST, { deltaMs: -30 * SEC });
    assert.equal(clock(d).remainingDiffersFromDuration, true);

    d.dispatch(E.GAME_SET_DURATION, { durationMs: 20 * MIN });
    d.dispatch(E.GAME_SET_INTERVAL, { intervalSeconds: 90 });
    assert.equal(clock(d).durationMs, 20 * MIN);
    assert.equal(clock(d).remainingMs, 20 * MIN);
    assert.equal(clock(d).remainingDiffersFromDuration, false);
    assert.equal(clock(d).intervalSeconds, 90);

    d.dispatch(E.GAME_START);
    d.dispatch(E.GAME_SET_DURATION, { durationMs: 10 * MIN });
    d.dispatch(E.GAME_SET_INTERVAL, { intervalSeconds: null });
    assert.equal(clock(d).durationMs, 20 * MIN);
    assert.equal(clock(d).intervalSeconds, 90);
    assert.equal(clock(d).settingsEditable, false);
  });

  it('ungültige Spieldauer und Reihenzeit werden ignoriert', () => {
    const d = atGame1();
    d.dispatch(E.GAME_SET_DURATION, { durationMs: 30 * SEC });
    d.dispatch(E.GAME_SET_INTERVAL, { intervalSeconds: 10 });
    assert.equal(clock(d).durationMs, 24 * MIN);
    assert.equal(clock(d).intervalSeconds, 60);
  });

  it('Reihenzeit „aus“', () => {
    const d = atGame1().dispatch(E.GAME_SET_INTERVAL, { intervalSeconds: null });
    assert.equal(clock(d).intervalSeconds, null);
    assert.equal(q.blockList(d.state)[BLOCK.GAME_1].withoutInterval, true);
  });

  it('Restzeit 00:00 im Status stopped: Start nicht möglich, Hinweis', () => {
    const d = atGame1().dispatch(E.REMAINING_SET, { remainingMs: 0 });
    assert.equal(clock(d).status, TimerStatus.STOPPED);
    d.dispatch(E.GAME_START);
    assert.equal(clock(d).status, TimerStatus.STOPPED);
    assert.match(q.spaceAction(d.state, d.mono).hint, /Restzeit 00:00/);
  });

  it('Einstieg in ein laufendes Spiel: Spieldauer bleibt, Restzeit korrigiert, Start im richtigen Moment', () => {
    const d = atGame1().dispatch(E.REMAINING_SET, { remainingMs: 17 * MIN + 30 * SEC });
    assert.equal(clock(d).durationMs, 24 * MIN);
    assert.equal(clock(d).remainingDiffersFromDuration, true);
    d.dispatch(E.GAME_START).advance(1500);
    assert.equal(clock(d).remainingMs, 17 * MIN + 28_500);
  });
});

describe('Zeitkorrektur und Sync (5.2, 5.3)', () => {
  it('Korrekturen in Uhrzeitblöcken sind nicht verfügbar', () => {
    const d = createDriver().load();
    assert.equal(q.correctionAvailability(d.state, d.mono).available, false);
    assert.equal(q.syncAvailability(d.state, d.mono).available, false);
    d.dispatch(E.REMAINING_ADJUST, { deltaMs: 10 * SEC });
    assert.equal(clock(d), null);
  });

  it('absolute Eingabe gilt ab Bestätigung', () => {
    const d = atGame1().dispatch(E.GAME_START).advance(5 * SEC);
    d.dispatch(E.REMAINING_SET, { remainingMs: 23 * MIN }).advance(2 * SEC);
    assert.equal(clock(d).remainingMs, 23 * MIN - 2 * SEC);
  });

  it('Korrektur auf 00:00 bei laufendem Timer → finished', () => {
    const d = atGame1().dispatch(E.GAME_START).advance(SEC).dispatch(E.REMAINING_SET, { remainingMs: 0 });
    assert.equal(clock(d).status, TimerStatus.FINISHED);
  });

  it('Sync nur bei laufendem Spiel, sonst Hinweis', () => {
    const d = atGame1();
    assert.match(q.syncAvailability(d.state, d.mono).hint, /erst „Start“/);
    d.dispatch(E.SYNC);
    assert.equal(clock(d).remainingMs, 24 * MIN);

    d.dispatch(E.GAME_START).advance(7_700);
    assert.equal(q.syncAvailability(d.state, d.mono).available, true);
    d.dispatch(E.SYNC);
    assert.equal(clock(d).remainingMs, 23 * MIN + 50 * SEC);
    assert.equal(clock(d).status, TimerStatus.RUNNING);
  });

  it('Sync-Hinweis nennt die passende Aktion (5.3, 10.1)', () => {
    const d = atGame1().dispatch(E.GAME_START).dispatch(E.GAME_PAUSE);
    assert.match(q.syncAvailability(d.state, d.mono).hint, /erst „Weiter“/);
    d.dispatch(E.REMAINING_SET, { remainingMs: 0 });
    assert.match(q.syncAvailability(d.state, d.mono).hint, /abgelaufen/);
  });

  it('Sync ▼ ohne Richtung: App 6 s hinter der Tafel → abgerundet (5.3)', () => {
    // Pfiff bei 0, App 6 s später gestartet; nach 16 s springt die Tafel auf 23:50, App zeigt 23:56.
    const d = atGame1().dispatch(E.GAME_START).advance(4 * SEC);
    d.dispatch(E.SYNC);
    assert.equal(clock(d).remainingMs, 23 * MIN + 50 * SEC);
  });

  it('Sync ▲: App 7 s vor der Tafel → aufgerundet, unbekannte Richtung gilt als ▼ (5.3)', () => {
    const d = atGame1().dispatch(E.GAME_START).advance(17 * SEC); // App 23:43, Tafel 23:50
    d.dispatch(E.SYNC, { direction: 'up' });
    assert.equal(clock(d).remainingMs, 23 * MIN + 50 * SEC);
    assert.equal(clock(d).status, TimerStatus.RUNNING);
    const other = atGame1().dispatch(E.GAME_START).advance(17 * SEC);
    other.dispatch(E.SYNC, { direction: 'seitwärts' });
    assert.equal(clock(other).remainingMs, 23 * MIN + 40 * SEC);
  });

  it('Sync auf 00:00 → finished', () => {
    const d = atGame1().dispatch(E.GAME_SET_DURATION, { durationMs: MIN }).dispatch(E.GAME_START).advance(56 * SEC);
    d.dispatch(E.SYNC);
    assert.equal(clock(d).status, TimerStatus.FINISHED);
  });
});

describe('Nächster Block (4.5)', () => {
  it('Bestätigung nur bei laufendem oder pausiertem Spiel', () => {
    const d = atGame1();
    assert.equal(q.nextBlockRequirement(d.state, d.mono).confirmLeavingGame, false);
    d.dispatch(E.GAME_START);
    assert.equal(q.nextBlockRequirement(d.state, d.mono).confirmLeavingGame, true);
    d.dispatch(E.GAME_PAUSE);
    assert.equal(q.nextBlockRequirement(d.state, d.mono).confirmLeavingGame, true);
    d.dispatch(E.REMAINING_SET, { remainingMs: 0 });
    assert.equal(q.nextBlockRequirement(d.state, d.mono).confirmLeavingGame, false);
  });

  it('im Uhrzeitblock zeigt die große Taste „Weiter zu: …“', () => {
    const d = createDriver().load();
    const button = q.primaryButton(d.state, d.mono);
    assert.equal(button.action, PrimaryAction.NEXT_BLOCK);
    assert.equal(button.targetName, 'Spiel 1');
    assert.match(q.spaceAction(d.state, d.mono).hint, /Kein Spiel aktiv/);
  });

  it('beim letzten Block nicht verfügbar', () => {
    const d = createDriver().load().dispatch(E.BLOCK_JUMP, { index: BLOCK.TEARDOWN });
    assert.equal(q.nextBlockRequirement(d.state, d.mono).available, false);
    d.dispatch(E.BLOCK_NEXT);
    assert.equal(q.activeBlockInfo(d.state).index, BLOCK.TEARDOWN);
    assert.equal(q.primaryButton(d.state, d.mono).action, PrimaryAction.NONE);
  });

  it('schreibt den bisherigen Durchlauf fest: abgeschlossen bzw. unterbrochen', () => {
    const d = createDriver().load().dispatch(E.BLOCK_NEXT);
    assert.equal(statusOf(d, BLOCK.PREP), BlockListStatus.COMPLETED);

    d.dispatch(E.GAME_START).advance(MIN).dispatch(E.BLOCK_NEXT);
    assert.equal(statusOf(d, BLOCK.GAME_1), BlockListStatus.INTERRUPTED);
    assert.equal(q.blockList(d.state)[BLOCK.GAME_1].interruptedRemainingMs, 23 * MIN);
  });

  it('ein abgelaufenes Spiel gilt als abgeschlossen', () => {
    const d = atGame1().dispatch(E.GAME_SET_DURATION, { durationMs: MIN }).dispatch(E.GAME_START).advance(61 * SEC);
    d.dispatch(E.BLOCK_NEXT);
    assert.equal(statusOf(d, BLOCK.GAME_1), BlockListStatus.COMPLETED);
  });

  it('ein nie gestarteter Spieldurchlauf wird verworfen (4.1)', () => {
    const d = atGame1().dispatch(E.BLOCK_NEXT);
    assert.equal(statusOf(d, BLOCK.GAME_1), BlockListStatus.PLANNED);
    assert.equal(q.jumpRequirement(d.state, BLOCK.GAME_1, d.mono).choice, null);
  });

  it('zu einem bereits gelaufenen Spielblock: Rückfrage nötig, ohne Wahl keine Aktion', () => {
    const d = interruptedGame1().dispatch(E.BLOCK_JUMP, { index: BLOCK.PAUSE_1 });
    const req = q.nextBlockRequirement(d.state, d.mono);
    assert.equal(req.choice, null);
    d.dispatch(E.BLOCK_JUMP, { index: BLOCK.PREP });
    const toGame = q.nextBlockRequirement(d.state, d.mono);
    assert.deepEqual(toGame.choice, { durationMs: 24 * MIN, intervalSeconds: 60, remainingMs: 20 * MIN });

    d.dispatch(E.BLOCK_NEXT);
    assert.equal(q.activeBlockInfo(d.state).index, BLOCK.PREP);
    d.dispatch(E.BLOCK_NEXT, { mode: 'continue' });
    assert.equal(q.activeBlockInfo(d.state).index, BLOCK.GAME_1);
    assert.equal(clock(d).status, TimerStatus.PAUSED);
  });
});

describe('Springen (4.6)', () => {
  it('der aktive Block ist kein Sprungziel', () => {
    const d = createDriver().load();
    assert.equal(q.jumpRequirement(d.state, BLOCK.PREP, d.mono).allowed, false);
    assert.equal(q.jumpRequirement(d.state, 99, d.mono).allowed, false);
    d.dispatch(E.BLOCK_JUMP, { index: BLOCK.PREP });
    assert.equal(q.undoRemainingMs(d.state, d.mono), 0);
  });

  it('Rückfrage nennt ein laufendes Spiel, das verlassen wird', () => {
    const d = atGame1().dispatch(E.GAME_START);
    assert.equal(q.jumpRequirement(d.state, BLOCK.PAUSE_2, d.mono).leavingGameInProgress, true);
  });

  it('„Neu starten“: neuer Durchlauf mit Werten des letzten Durchlaufs, Restzeit = Spieldauer', () => {
    const d = atGame1().dispatch(E.GAME_SET_DURATION, { durationMs: 20 * MIN }).dispatch(E.GAME_SET_INTERVAL, { intervalSeconds: 90 });
    d.dispatch(E.GAME_START).advance(3 * MIN).dispatch(E.BLOCK_JUMP, { index: BLOCK.GAME_2 });
    d.dispatch(E.BLOCK_JUMP, { index: BLOCK.GAME_1, mode: 'restart' });
    const c = clock(d);
    assert.equal(c.status, TimerStatus.STOPPED);
    assert.equal(c.durationMs, 20 * MIN);
    assert.equal(c.intervalSeconds, 90);
    assert.equal(c.remainingMs, 20 * MIN);
  });

  it('„Weitermachen“: übernimmt Restzeit, Status paused; läuft erst nach „Weiter“', () => {
    const d = interruptedGame1().dispatch(E.BLOCK_JUMP, { index: BLOCK.GAME_1, mode: 'continue' }).advance(5 * SEC);
    assert.equal(clock(d).status, TimerStatus.PAUSED);
    assert.equal(clock(d).remainingMs, 20 * MIN);
    d.dispatch(E.GAME_RESUME).advance(SEC);
    assert.equal(clock(d).remainingMs, 20 * MIN - SEC);
  });

  it('„Weitermachen“ bei Restzeit 00:00 → finished', () => {
    const d = atGame1().dispatch(E.GAME_SET_DURATION, { durationMs: MIN }).dispatch(E.GAME_START).advance(61 * SEC);
    d.dispatch(E.BLOCK_NEXT).dispatch(E.BLOCK_JUMP, { index: BLOCK.GAME_1, mode: 'continue' });
    assert.equal(clock(d).status, TimerStatus.FINISHED);
  });

  it('ohne Wahl wird ein Sprung zu einem gelaufenen Spielblock nicht ausgeführt', () => {
    const d = interruptedGame1().dispatch(E.BLOCK_JUMP, { index: BLOCK.GAME_1 });
    assert.equal(q.activeBlockInfo(d.state).index, BLOCK.GAME_2);
  });

  it('ein verlassener „Weitermachen“-Durchlauf ohne Start lässt den alten Durchlauf unverändert', () => {
    const d = interruptedGame1().dispatch(E.BLOCK_JUMP, { index: BLOCK.GAME_1, mode: 'continue' });
    d.dispatch(E.REMAINING_ADJUST, { deltaMs: -60 * SEC }).dispatch(E.BLOCK_JUMP, { index: BLOCK.GAME_2 });
    assert.equal(statusOf(d, BLOCK.GAME_1), BlockListStatus.INTERRUPTED);
    assert.equal(q.blockList(d.state)[BLOCK.GAME_1].interruptedRemainingMs, 20 * MIN);
  });

  it('Vorwärtssprung kennzeichnet ausgelassene Blöcke ohne Durchlauf als übersprungen', () => {
    const d = createDriver().load().dispatch(E.BLOCK_JUMP, { index: BLOCK.PAUSE_2 });
    assert.deepEqual(q.blockList(d.state).map((b) => b.status), [
      BlockListStatus.COMPLETED, BlockListStatus.SKIPPED, BlockListStatus.SKIPPED, BlockListStatus.SKIPPED,
      BlockListStatus.ACTIVE, BlockListStatus.PLANNED, BlockListStatus.PLANNED, BlockListStatus.PLANNED,
    ]);
  });

  it('die Kennzeichnung entfällt, sobald der Block einen Durchlauf erhält; nach dem aktiven Block nie', () => {
    const d = createDriver().load().dispatch(E.BLOCK_JUMP, { index: BLOCK.PAUSE_2 });
    d.dispatch(E.BLOCK_JUMP, { index: BLOCK.PAUSE_1 });
    assert.equal(statusOf(d, BLOCK.GAME_1), BlockListStatus.SKIPPED);
    assert.equal(statusOf(d, BLOCK.PAUSE_1), BlockListStatus.ACTIVE);
    assert.equal(statusOf(d, BLOCK.GAME_2), BlockListStatus.PLANNED);
    d.dispatch(E.BLOCK_NEXT);
    assert.equal(statusOf(d, BLOCK.PAUSE_1), BlockListStatus.COMPLETED);
  });

  it('nach einem Sprung läuft kein Spieltimer von selbst', () => {
    const d = createDriver().load().dispatch(E.BLOCK_JUMP, { index: BLOCK.GAME_3 }).advance(MIN);
    assert.equal(clock(d).status, TimerStatus.STOPPED);
  });
});

describe('Block neu starten (4.9)', () => {
  it('nur bei Spielblöcken; Bestätigung nur bei running/paused', () => {
    const d = createDriver().load();
    assert.equal(q.restartRequirement(d.state).available, false);
    d.dispatch(E.BLOCK_RESTART);
    assert.equal(q.undoRemainingMs(d.state, d.mono), 0);

    d.dispatch(E.BLOCK_NEXT);
    assert.deepEqual(q.restartRequirement(d.state), { available: true, needsConfirm: false });
    d.dispatch(E.GAME_START);
    assert.deepEqual(q.restartRequirement(d.state), { available: true, needsConfirm: true });
  });

  it('neuer Durchlauf: stopped, gleiche Spieldauer und Reihenzeit, Restzeit = Spieldauer', () => {
    const d = atGame1().dispatch(E.GAME_SET_DURATION, { durationMs: 20 * MIN }).dispatch(E.GAME_START).advance(30 * SEC);
    d.dispatch(E.BLOCK_RESTART);
    const c = clock(d);
    assert.equal(c.status, TimerStatus.STOPPED);
    assert.equal(c.durationMs, 20 * MIN);
    assert.equal(c.remainingMs, 20 * MIN);
    assert.equal(c.settingsEditable, true);
  });

  it('auch aus stopped: übernimmt die eingestellten Werte des verworfenen Durchlaufs', () => {
    const d = atGame1().dispatch(E.GAME_SET_INTERVAL, { intervalSeconds: 45 }).dispatch(E.BLOCK_RESTART);
    assert.equal(clock(d).intervalSeconds, 45);
  });
});

describe('Rückgängig (4.7)', () => {
  it('stellt den vorherigen Durchlauf wieder her; ein laufender Timer läuft weiter, als wäre nicht gewechselt worden', () => {
    const d = atGame1().dispatch(E.GAME_START).advance(MIN).dispatch(E.BLOCK_NEXT);
    assert.equal(q.activeBlockInfo(d.state).index, BLOCK.PAUSE_1);
    d.advance(4 * SEC);
    assert.equal(q.undoRemainingMs(d.state, d.mono), 6 * SEC);

    d.dispatch(E.UNDO);
    assert.equal(q.activeBlockInfo(d.state).index, BLOCK.GAME_1);
    assert.equal(clock(d).status, TimerStatus.RUNNING);
    assert.equal(clock(d).remainingMs, 23 * MIN - 4 * SEC);
    assert.equal(statusOf(d, BLOCK.PAUSE_1), BlockListStatus.PLANNED);
    assert.equal(q.undoRemainingMs(d.state, d.mono), 0);
  });

  it('ein pausierter Timer wird unverändert pausiert wiederhergestellt', () => {
    const d = atGame1().dispatch(E.GAME_START).advance(MIN).dispatch(E.GAME_PAUSE);
    d.dispatch(E.BLOCK_NEXT).advance(5 * SEC).dispatch(E.UNDO);
    assert.equal(clock(d).status, TimerStatus.PAUSED);
    assert.equal(clock(d).remainingMs, 23 * MIN);
  });

  it('erreicht der weiterlaufende Timer dabei 00:00 → finished', () => {
    const d = atGame1().dispatch(E.GAME_SET_DURATION, { durationMs: MIN }).dispatch(E.GAME_START).advance(55 * SEC);
    d.dispatch(E.BLOCK_NEXT).advance(8 * SEC).dispatch(E.UNDO);
    assert.equal(clock(d).status, TimerStatus.FINISHED);
    assert.equal(clock(d).remainingMs, 0);
  });

  it('stellt einen verworfenen, nie gestarteten Durchlauf wieder her', () => {
    const d = atGame1().dispatch(E.GAME_SET_INTERVAL, { intervalSeconds: 90 }).dispatch(E.BLOCK_NEXT).dispatch(E.UNDO);
    assert.equal(clock(d).intervalSeconds, 90);
    assert.equal(clock(d).status, TimerStatus.STOPPED);
  });

  it('entfernt durch den Sprung gesetzte Übersprungen-Kennzeichnungen', () => {
    const d = createDriver().load().dispatch(E.BLOCK_JUMP, { index: BLOCK.PAUSE_2 }).dispatch(E.UNDO);
    assert.equal(statusOf(d, BLOCK.GAME_1), BlockListStatus.PLANNED);
    assert.equal(statusOf(d, BLOCK.PREP), BlockListStatus.ACTIVE);
  });

  it('macht „Block neu starten“ rückgängig', () => {
    const d = atGame1().dispatch(E.GAME_START).advance(MIN).dispatch(E.BLOCK_RESTART).advance(2 * SEC).dispatch(E.UNDO);
    assert.equal(clock(d).status, TimerStatus.RUNNING);
    assert.equal(clock(d).remainingMs, 23 * MIN - 2 * SEC);
  });

  it('Frist endet nach 10 Sekunden', () => {
    const d = atGame1().dispatch(E.BLOCK_NEXT).advance(10 * SEC);
    assert.equal(q.undoRemainingMs(d.state, d.mono), 0);
    d.dispatch(E.UNDO);
    assert.equal(q.activeBlockInfo(d.state).index, BLOCK.PAUSE_1);
  });

  it('Frist endet vorzeitig durch eine Aktion am neuen Durchlauf, nicht durch Takte', () => {
    const d = createDriver().load().dispatch(E.BLOCK_NEXT).advance(2 * SEC);
    assert.ok(q.undoRemainingMs(d.state, d.mono) > 0);
    d.dispatch(E.GAME_START);
    assert.equal(q.undoRemainingMs(d.state, d.mono), 0);
  });

  it('eine nicht ausführbare Aktion beendet die Frist nicht', () => {
    const d = createDriver().load().dispatch(E.BLOCK_NEXT);
    d.dispatch(E.SYNC);
    assert.ok(q.undoRemainingMs(d.state, d.mono) > 0);
  });

  it('ein erneuter Blockwechsel ersetzt das Rückgängig-Angebot (nur eine Stufe)', () => {
    const d = createDriver().load().dispatch(E.BLOCK_NEXT).dispatch(E.BLOCK_NEXT).dispatch(E.UNDO);
    assert.equal(q.activeBlockInfo(d.state).index, BLOCK.GAME_1);
    d.dispatch(E.UNDO);
    assert.equal(q.activeBlockInfo(d.state).index, BLOCK.GAME_1);
  });
});

describe('Laufzeitvorgabe für folgende Spiele (4.12)', () => {
  function withDefaults() {
    return atGame1()
      .dispatch(E.GAME_SET_DURATION, { durationMs: 20 * MIN, applyToFollowing: true })
      .dispatch(E.GAME_SET_INTERVAL, { intervalSeconds: 90, applyToFollowing: true });
  }

  it('gilt für den Ankerblock und alle folgenden Spielblöcke ohne gestarteten Durchlauf', () => {
    const d = withDefaults();
    assert.deepEqual(q.runtimeDefaults(d.state), { durationMs: 20 * MIN, hasInterval: true, intervalSeconds: 90 });
    d.dispatch(E.GAME_START).advance(MIN).dispatch(E.BLOCK_JUMP, { index: BLOCK.GAME_3 });
    assert.equal(clock(d).durationMs, 20 * MIN);
    assert.equal(clock(d).intervalSeconds, 90);
    assert.equal(clock(d).remainingMs, 20 * MIN);
  });

  it('gilt nicht für Spielblöcke vor dem Ankerblock', () => {
    const d = createDriver().load().dispatch(E.BLOCK_JUMP, { index: BLOCK.GAME_2 })
      .dispatch(E.GAME_SET_DURATION, { durationMs: 20 * MIN, applyToFollowing: true })
      .dispatch(E.BLOCK_JUMP, { index: BLOCK.GAME_1 });
    assert.equal(clock(d).durationMs, 24 * MIN);
  });

  it('nur „für alle folgenden“ anhaken setzt die korrigierte Restzeit nicht zurück', () => {
    const d = atGame1().dispatch(E.REMAINING_SET, { remainingMs: 17 * MIN })
      .dispatch(E.GAME_SET_DURATION, { durationMs: 24 * MIN, applyToFollowing: true });
    assert.equal(clock(d).remainingMs, 17 * MIN);
    assert.equal(q.runtimeDefaults(d.state).durationMs, 24 * MIN);
  });

  it('ohne „für alle folgenden“ bleibt eine Änderung auf das Spiel beschränkt', () => {
    const d = atGame1().dispatch(E.GAME_SET_DURATION, { durationMs: 20 * MIN });
    assert.equal(q.runtimeDefaults(d.state).durationMs, null);
    d.dispatch(E.BLOCK_JUMP, { index: BLOCK.GAME_2 });
    assert.equal(clock(d).durationMs, 24 * MIN);
  });

  it('Spieldauer und Reihenzeit getrennt', () => {
    const d = atGame1().dispatch(E.GAME_SET_INTERVAL, { intervalSeconds: 90, applyToFollowing: true });
    d.dispatch(E.BLOCK_JUMP, { index: BLOCK.GAME_2 });
    assert.equal(clock(d).durationMs, 24 * MIN);
    assert.equal(clock(d).intervalSeconds, 90);
  });

  it('ein einzelnes Spiel kann vor dem Start abweichen, ohne die Vorgabe zu ändern', () => {
    const d = withDefaults().dispatch(E.BLOCK_JUMP, { index: BLOCK.GAME_2 })
      .dispatch(E.GAME_SET_DURATION, { durationMs: 15 * MIN });
    assert.equal(clock(d).durationMs, 15 * MIN);
    assert.equal(q.runtimeDefaults(d.state).durationMs, 20 * MIN);
  });

  it('Aufheben setzt ein wartendes Spiel mit Vorgabewerten auf die Planwerte zurück', () => {
    const d = withDefaults().dispatch(E.BLOCK_JUMP, { index: BLOCK.GAME_2 });
    d.dispatch(E.DEFAULT_CLEAR, { field: 'duration' }).dispatch(E.DEFAULT_CLEAR, { field: 'interval' });
    assert.equal(clock(d).durationMs, 24 * MIN);
    assert.equal(clock(d).remainingMs, 24 * MIN);
    assert.equal(clock(d).intervalSeconds, 60);
    assert.deepEqual(q.runtimeDefaults(d.state), { durationMs: null, hasInterval: false, intervalSeconds: null });
  });

  it('Aufheben lässt abweichend eingestellte Werte stehen', () => {
    const d = withDefaults().dispatch(E.BLOCK_JUMP, { index: BLOCK.GAME_2 })
      .dispatch(E.GAME_SET_DURATION, { durationMs: 15 * MIN })
      .dispatch(E.DEFAULT_CLEAR, { field: 'duration' });
    assert.equal(clock(d).durationMs, 15 * MIN);
  });

  it('Aufheben ändert ein bereits laufendes Spiel nicht', () => {
    const d = withDefaults().dispatch(E.GAME_START).dispatch(E.DEFAULT_CLEAR, { field: 'duration' });
    assert.equal(clock(d).durationMs, 20 * MIN);
  });

  it('die Blockliste zeigt den Reihenzeit-Hinweis nach effektiver Reihenzeit', () => {
    const d = atGame1().dispatch(E.GAME_SET_INTERVAL, { intervalSeconds: null, applyToFollowing: true });
    const list = q.blockList(d.state);
    assert.equal(list[BLOCK.GAME_2].withoutInterval, true);
    assert.equal(list[BLOCK.GAME_3].withoutInterval, true);
  });
});

describe('Takt-Lücken (11.5 Nr. 8)', () => {
  it('Standby: laufender Spieltimer pausiert rückdatiert auf den letzten Takt', () => {
    const d = atGame1().dispatch(E.GAME_START).advance(10 * SEC);
    d.jump(30 * MIN).dispatch(E.TICK);
    assert.equal(clock(d).status, TimerStatus.PAUSED);
    assert.equal(clock(d).remainingMs, 24 * MIN - 10 * SEC);
  });

  it('Uhrzeitsprung beeinflusst die Spieluhr nicht', () => {
    const d = atGame1().dispatch(E.GAME_START).advance(10 * SEC);
    d.shiftWall(60 * MIN).advance(5 * SEC);
    assert.equal(q.lastTickGap(d.state).kind, 'wallJump');
    assert.equal(clock(d).status, TimerStatus.RUNNING);
    assert.equal(clock(d).remainingMs, 24 * MIN - 15 * SEC);
  });
});
