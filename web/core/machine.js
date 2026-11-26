// Kern als reiner Zustandsautomat (Spezifikation 11.5 Nr. 4):
//   reduce(Zustand, Ereignis) → { state: neuer Zustand, effects: Ereignis-Effekte }
//
// Regeln:
// - Keine Seiteneffekte, keine Zeitabfragen, kein DOM, keine Plattform-Aufrufe.
//   Die Zeit kommt ausschließlich über den Zeitstempel des Ereignisses.
// - Der übergebene Zustand wird nie verändert; es entsteht ein neues Objekt.
// - Vor jedem Ereignis wird zuerst die Zeit bis zu seinem Zeitstempel
//   fortgeschrieben (Zeitablauf, Takt-Lücken, Ablauf der Rückgängig-Frist).
// - Nicht mögliche Aktionen (z. B. Start bei laufendem Timer) ändern nichts.
//   Die Oberfläche fragt die Verfügbarkeit vorher über queries.js ab.
// - Ereignis-Effekte sind Objekte { type, key, payload }; Zustands-Effekte
//   werden über queries.js aus dem Zustand abgeleitet (11.5 Nr. 5).

import { EventType, assertValidEvent } from './events.js';
import { GapKind, classifyTickGap } from './ticks.js';
import { validatePlan } from './plan.js';
import { UNDO_WINDOW_MS } from './time.js';
import * as tm from './tournament.js';

const NO_EFFECTS = Object.freeze([]);

/** Ereignisse, die eine laufende Rückgängig-Frist nicht beenden. */
const KEEPS_UNDO = new Set([EventType.TICK, EventType.UNDO]);

const handlers = {
  [EventType.TICK]: (state) => state,

  [EventType.TOURNAMENT_LOAD]: (state, { at, payload }) => {
    const { errors } = validatePlan(payload.plan);
    if (errors.length > 0) {
      throw new Error(`Fehlerhafter Plan darf nicht geladen werden: ${errors[0].message}`);
    }
    return { ...state, tournament: tm.createTournament(payload, at), undo: null };
  },

  [EventType.TOURNAMENT_END]: (state) => ({ ...state, tournament: null, undo: null }),

  [EventType.CORRECTION_APPLY]: withTournament((t, { payload }) => (
    tm.applyCorrection(t, payload.plan, { shiftFixedTimes: Boolean(payload.shiftFixedTimes) }) ?? t
  )),

  [EventType.CLOCK_BLOCK_SET_END]: withTournament((t, { payload }) => (
    tm.moveClockBlockEnd(t, payload.targetMs).tournament ?? t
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
  [EventType.SYNC]: withTournament((t, { at }) => tm.syncGame(t, at).tournament),

  [EventType.BLOCK_NEXT]: blockChange((t, { at, payload }) => tm.nextBlock(t, payload?.mode, at)),
  [EventType.BLOCK_JUMP]: blockChange((t, { at, payload }) => tm.jumpToBlock(t, payload.index, payload.mode, at)),
  [EventType.BLOCK_RESTART]: blockChange((t, { at }) => tm.restartActiveBlock(t, at)),

  [EventType.UNDO]: (state, { at }) => {
    if (!state.undo) return state;
    // Der Stand vor dem Wechsel enthält die Anker der Spieluhr. Ein damals
    // laufender Timer läuft dadurch weiter, als wäre nicht gewechselt worden;
    // erreicht er dabei 00:00, wechselt er still nach `finished` (4.7).
    const { tournament } = tm.advanceTime(state.undo.tournament, at.mono);
    return { ...state, tournament, undo: null };
  },
};

function withTournament(operation) {
  return (state, event) => {
    if (!state.tournament) return state;
    const tournament = operation(state.tournament, event);
    return tournament === state.tournament ? state : { ...state, tournament };
  };
}

function blockChange(operation) {
  return (state, event) => {
    if (!state.tournament) return state;
    const tournament = operation(state.tournament, event);
    if (!tournament) return state;
    return { ...state, tournament, undo: { tournament: state.tournament, at: event.at } };
  };
}

/** Schreibt die Zeit bis zum Zeitstempel des Ereignisses fort. */
function passTime(state, at) {
  const gap = classifyTickGap(state.ticks.last, at);
  let { tournament, undo } = state;

  if (tournament && gap.kind === GapKind.STALL) {
    // Standby/Hintergrund: nie als normaler Zeitablauf werten – Pause rückdatiert
    // auf den letzten Takt (11.5 Nr. 8, 9.2).
    tournament = tm.pauseGameAt(tournament, state.ticks.last.mono);
  }
  if (tournament) {
    // Phase 3: Erreichen von 00:00 löst hier das Endsignal aus (reachedZero).
    tournament = tm.advanceTime(tournament, at.mono).tournament;
  }
  if (undo && at.mono - undo.at.mono >= UNDO_WINDOW_MS) undo = null;

  const lastGap = gap.kind === GapKind.NONE
    ? state.ticks.lastGap
    : { kind: gap.kind, monoDelta: gap.monoDelta, wallDelta: gap.wallDelta, at };

  return { ...state, tournament, undo, ticks: { last: at, lastGap } };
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

  const current = passTime(state, event.at);
  let next = handler(current, event);

  // Jede ausgeführte Aktion am neuen Durchlauf beendet die Rückgängig-Frist (4.7).
  const changed = next.tournament !== current.tournament;
  if (changed && !KEEPS_UNDO.has(event.type) && next.undo === current.undo) {
    next = { ...next, undo: null };
  }
  return { state: next, effects: NO_EFFECTS };
}
