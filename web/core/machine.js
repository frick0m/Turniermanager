// Kern als reiner Zustandsautomat (Spezifikation 11.5 Nr. 4):
//   reduce(Zustand, Ereignis) → { state: neuer Zustand, effects: Ereignis-Effekte }
//
// Regeln:
// - Keine Seiteneffekte, keine Zeitabfragen, kein DOM, keine Plattform-Aufrufe.
//   Die Zeit kommt ausschließlich über den Zeitstempel des Ereignisses.
// - Der übergebene Zustand wird nie verändert; es entsteht ein neues Objekt.
// - Vor jedem Ereignis wird zuerst die Zeit bis zu seinem Zeitstempel
//   fortgeschrieben (Zeitablauf mit Buzzer-Marken und Endsignal, Takt-Lücken,
//   Pausen-Countdown, Ablauf der Rückgängig-Frist).
// - Nicht mögliche Aktionen (z. B. Start bei laufendem Timer) ändern nichts.
//   Die Oberfläche fragt die Verfügbarkeit vorher über queries.js ab.
// - Ereignis-Effekte sind Objekte { type, key, payload }; Signale haben den Typ
//   `signal` und einen Schlüssel, der Doppelausführung verhindert. Zustands-
//   Effekte werden über queries.js aus dem Zustand abgeleitet (11.5 Nr. 5).

import { EventType, assertValidEvent } from './events.js';
import { GapKind, classifyTickGap } from './ticks.js';
import { validatePlan } from './plan.js';
import { UNDO_WINDOW_MS } from './time.js';
import * as tm from './tournament.js';
import * as clockBlocks from './clockBlocks.js';
import * as correction from './correction.js';

export const EffectType = Object.freeze({
  SIGNAL: 'signal',
});

/** Ereignisse, die eine laufende Rückgängig-Frist nicht beenden. */
const KEEPS_UNDO = new Set([EventType.TICK, EventType.UNDO]);

/** Vereinheitlicht Ergebnisse: Turnier oder { tournament, signals }. */
function outcome(result) {
  if (result && Array.isArray(result.signals)) return result;
  return { tournament: result, signals: [] };
}

function withTournament(operation) {
  return (state, event) => {
    if (!state.tournament) return { state };
    const { tournament, signals } = outcome(operation(state.tournament, event));
    return { state: tournament === state.tournament ? state : { ...state, tournament }, signals };
  };
}

function blockChange(operation) {
  return (state, event) => {
    if (!state.tournament) return { state };
    const tournament = operation(state.tournament, event);
    if (!tournament) return { state };
    return { state: { ...state, tournament, undo: { tournament: state.tournament, at: event.at } } };
  };
}

const handlers = {
  [EventType.TICK]: (state) => ({ state }),

  [EventType.TOURNAMENT_LOAD]: (state, { at, payload }) => {
    // Zurücksetzen mit der Turnierkopie (4.10): zeitliche Konflikte sind dort nur Warnungen (8.3).
    const { errors } = validatePlan(payload.plan, { running: Boolean(payload.fromCopy) });
    if (errors.length > 0) {
      throw new Error(`Fehlerhafter Plan darf nicht geladen werden: ${errors[0].message}`);
    }
    return { state: { ...state, tournament: tm.createTournament(payload, at), undo: null } };
  },

  [EventType.TOURNAMENT_END]: (state) => ({ state: { ...state, tournament: null, undo: null } }),

  [EventType.CORRECTION_APPLY]: withTournament((t, { at, payload }) => (
    correction.applyCorrection(t, payload.plan, { shiftFixedTimes: Boolean(payload.shiftFixedTimes) }, at.wall) ?? t
  )),

  [EventType.CLOCK_BLOCK_SET_END]: withTournament((t, { at, payload }) => (
    clockBlocks.moveClockBlockEnd(t, payload.targetMs, at.wall).tournament ?? t
  )),

  [EventType.GAME_START]: withTournament((t, { at }) => tm.startGame(t, at)),
  [EventType.GAME_PAUSE]: withTournament((t, { at }) => tm.pauseGame(t, at)),
  [EventType.GAME_RESUME]: withTournament((t, { at }) => tm.resumeGame(t, at)),
  [EventType.GAME_SET_DURATION]: withTournament((t, { payload }) => (
    tm.setGameDuration(t, payload.durationMs, Boolean(payload.applyToFollowing))
  )),
  [EventType.GAME_SET_INTERVAL]: withTournament((t, { payload }) => (
    tm.setGameInterval(t, payload.intervalSeconds, Boolean(payload.applyToFollowing))
  )),
  [EventType.DEFAULT_CLEAR]: withTournament((t, { payload }) => tm.clearDefault(t, payload.field)),
  [EventType.REMAINING_ADJUST]: withTournament((t, { at, payload }) => tm.adjustRemaining(t, payload.deltaMs, at)),
  [EventType.REMAINING_SET]: withTournament((t, { at, payload }) => tm.setRemaining(t, payload.remainingMs, at)),
  [EventType.SYNC]: withTournament((t, { at }) => tm.syncGame(t, at)),

  [EventType.BLOCK_NEXT]: blockChange((t, { at, payload }) => tm.nextBlock(t, payload?.mode, at)),
  [EventType.BLOCK_JUMP]: blockChange((t, { at, payload }) => tm.jumpToBlock(t, payload.index, payload.mode, at)),
  [EventType.BLOCK_RESTART]: blockChange((t, { at }) => tm.restartActiveBlock(t, at)),

  [EventType.UNDO]: (state, { at }) => {
    if (!state.undo) return { state };
    // Der Stand vor dem Wechsel enthält die Anker der Spieluhr. Ein damals
    // laufender Timer läuft dadurch weiter, als wäre nicht gewechselt worden;
    // überschrittene Marken folgen der Nachhol-Regel, 00:00 ohne Endsignal (4.7).
    const { tournament, signals } = tm.advanceTime(state.undo.tournament, state.undo.at.mono, at.mono, { replay: true });
    return { state: { ...state, tournament: clockBlocks.disarmIfOverdue(tournament, at.wall), undo: null }, signals };
  },
};

/** Schreibt die Zeit bis zum Zeitstempel des Ereignisses fort. */
function passTime(state, at) {
  const previous = state.ticks.last;
  const gap = classifyTickGap(previous, at);
  let { tournament, undo } = state;
  const signals = [];

  if (tournament) {
    if (gap.kind === GapKind.STALL) {
      // Standby/Hintergrund: nie als normaler Zeitablauf werten – Pause rückdatiert
      // auf den letzten Takt (11.5 Nr. 8, 9.2).
      tournament = tm.pauseGameAt(tournament, previous.mono);
    }
    const elapsed = tm.advanceTime(tournament, previous?.mono ?? null, at.mono);
    const clockEnd = clockBlocks.checkClockBlockEnd(elapsed.tournament, previous?.wall ?? null, at.wall, gap.kind === GapKind.NONE);
    tournament = clockEnd.tournament;
    signals.push(...elapsed.signals, ...clockEnd.signals);
  }
  if (undo && at.mono - undo.at.mono >= UNDO_WINDOW_MS) undo = null;

  const lastGap = gap.kind === GapKind.NONE
    ? state.ticks.lastGap
    : { kind: gap.kind, monoDelta: gap.monoDelta, wallDelta: gap.wallDelta, at };

  return { state: { ...state, tournament, undo, ticks: { last: at, lastGap } }, signals };
}

function signalEffect(signal) {
  return { type: EffectType.SIGNAL, key: signal.key, payload: { kind: signal.kind, key: signal.key } };
}

/**
 * @param {object} state aktueller Zustand
 * @param {import('./events.js').CoreEvent} event
 * @returns {{ state: object, effects: Array<{type:string, key:string, payload?:object}> }}
 */
export function reduce(state, event) {
  assertValidEvent(event);
  const handler = handlers[event.type];
  if (!handler) throw new Error(`Unbekanntes Ereignis: ${event.type}`);

  const passed = passTime(state, event.at);
  const current = passed.state;
  const result = handler(current, event);
  let next = result.state;

  // Jede ausgeführte Aktion am neuen Durchlauf beendet die Rückgängig-Frist (4.7).
  const changed = next.tournament !== current.tournament;
  if (changed && !KEEPS_UNDO.has(event.type) && next.undo === current.undo) {
    next = { ...next, undo: null };
  }
  const signals = [...passed.signals, ...(result.signals ?? [])];
  return { state: next, effects: signals.map(signalEffect) };
}
