// Bedienaktionen: übersetzt Eingaben in Rückfragen und Kern-Ereignisse.
// Enthält keine Fachregeln – Verfügbarkeit und nötige Rückfragen liefert der
// Kern über queries.js, die Ausführung prüft er selbst noch einmal.

import { EventType as E } from '../core/events.js';
import * as q from '../core/queries.js';
import { validatePlan } from '../core/plan.js';
import { parseClockInput, REMAINING_MAX_MS, SECOND_MS, isValidGameDuration } from '../core/time.js';
import { confirmDialog, openDialog } from './dialog.js';
import { formatDuration, formatGameClock, formatInterval } from './format.js';

/**
 * @param {object} deps
 * @param {{ dispatch(type:string, payload?:object): void, getState(): object }} deps.store
 * @param {object} deps.platform
 * @param {{ now(): { mono:number, wall:number } }} deps.clock
 * @param {(message:string) => void} deps.showHint optischer Hinweis (nicht modal)
 * @param {(message:string, kind?:string) => void} deps.showBanner ungefragte Meldung (nicht modal)
 */
export function createActions({ store, platform, clock, showHint, showBanner }) {
  const state = () => store.getState();
  const mono = () => clock.now().mono;

  function hintIfNeeded(availability) {
    if (availability.hint) showHint(availability.hint);
  }

  function dispatchTimerAction(action) {
    switch (action) {
      case q.PrimaryAction.START: store.dispatch(E.GAME_START); return true;
      case q.PrimaryAction.PAUSE: store.dispatch(E.GAME_PAUSE); return true;
      case q.PrimaryAction.RESUME: store.dispatch(E.GAME_RESUME); return true;
      default: return false;
    }
  }

  function choiceLines(choice) {
    return [
      `Letzter Durchlauf: Spieldauer ${formatDuration(choice.durationMs)}, Reihenzeit ${formatInterval(choice.intervalSeconds)}, Restzeit ${formatGameClock(choice.remainingMs)}.`,
      '„Neu starten“ beginnt mit voller Spieldauer, „Weitermachen“ setzt bei der Restzeit fort (pausiert).',
    ];
  }

  /** Rückfrage „Neu starten / Weitermachen / Abbrechen“ (4.6). */
  function askRestartOrContinue(targetName, choice, leavingLine) {
    return openDialog({
      title: `„${targetName}“ wurde schon gespielt`,
      lines: [...(leavingLine ? [leavingLine] : []), ...choiceLines(choice)],
      actions: [
        { label: 'Neu starten', value: 'restart' },
        { label: 'Weitermachen', value: 'continue' },
      ],
    });
  }

  const actions = {
    /** Leertaste (10.1). */
    space() {
      const result = q.spaceAction(state(), mono());
      if (!dispatchTimerAction(result.action)) hintIfNeeded(result);
    },

    /** Große Taste: Start/Pause/Weiter bzw. „Weiter zu …“ (4.3, 10.1). */
    primary() {
      const result = q.primaryButton(state(), mono());
      if (result.action === q.PrimaryAction.NEXT_BLOCK) {
        actions.nextBlock();
      } else if (!dispatchTimerAction(result.action)) {
        hintIfNeeded(result);
      }
    },

    sync() {
      const availability = q.syncAvailability(state(), mono());
      if (availability.available) store.dispatch(E.SYNC);
      else hintIfNeeded(availability);
    },

    adjust(seconds) {
      const availability = q.correctionAvailability(state(), mono());
      if (availability.available) store.dispatch(E.REMAINING_ADJUST, { deltaMs: seconds * SECOND_MS });
      else hintIfNeeded(availability);
    },

    /** Absolute Restzeit, gültig ab Bestätigung (5.2). @returns {boolean} übernommen */
    setRemaining(text) {
      const availability = q.correctionAvailability(state(), mono());
      if (!availability.available) {
        hintIfNeeded(availability);
        return false;
      }
      const value = parseClockInput(text);
      if (value === null || value > REMAINING_MAX_MS) {
        showHint('Ungültige Restzeit – bitte MM:SS von 00:00 bis 180:00 eingeben');
        return false;
      }
      store.dispatch(E.REMAINING_SET, { remainingMs: value });
      return true;
    },

    /** Spieldauer im Status stopped (4.4). */
    setDuration(text, applyToFollowing) {
      const value = parseClockInput(text);
      if (value === null || !isValidGameDuration(value)) {
        showHint('Ungültige Spieldauer – bitte 01:00 bis 180:00 eingeben');
        return false;
      }
      store.dispatch(E.GAME_SET_DURATION, { durationMs: value, applyToFollowing });
      return true;
    },

    stepDuration(deltaMs, applyToFollowing) {
      const clockInfo = q.gameClock(state(), mono());
      if (!clockInfo?.settingsEditable) return;
      const value = clockInfo.durationMs + deltaMs;
      if (!isValidGameDuration(value)) {
        showHint('Spieldauer nur von 01:00 bis 180:00');
        return;
      }
      store.dispatch(E.GAME_SET_DURATION, { durationMs: value, applyToFollowing });
    },

    setInterval(intervalSeconds, applyToFollowing) {
      store.dispatch(E.GAME_SET_INTERVAL, { intervalSeconds, applyToFollowing });
    },

    clearDefault(field) {
      store.dispatch(E.DEFAULT_CLEAR, { field });
    },

    /** „Nächster Block“ mit Bestätigung bzw. Rückfrage in einem Dialog (4.5). */
    async nextBlock() {
      const req = q.nextBlockRequirement(state(), mono());
      if (!req.available) {
        showHint('Letzter Block – das Turnier wird über „Turnier beenden“ abgeschlossen');
        return;
      }
      const leavingLine = req.confirmLeavingGame ? 'Das laufende Spiel wird beendet.' : null;
      let mode;
      if (req.choice) {
        mode = await askRestartOrContinue(req.targetName, req.choice, leavingLine);
        if (!mode) return;
      } else if (req.confirmLeavingGame) {
        const ok = await confirmDialog({
          title: `Weiter zu „${req.targetName}“?`,
          lines: [leavingLine],
          confirmLabel: 'Nächster Block',
        });
        if (!ok) return;
      }
      store.dispatch(E.BLOCK_NEXT, mode ? { mode } : {});
    },

    /** Sprung über die Blockliste (4.6). */
    async jumpTo(index) {
      const req = q.jumpRequirement(state(), index, mono());
      if (!req.allowed) return;
      const leavingLine = req.leavingGameInProgress ? 'Das laufende Spiel wird verlassen.' : null;
      let mode;
      if (req.choice) {
        mode = await askRestartOrContinue(req.targetName, req.choice, leavingLine);
        if (!mode) return;
      } else {
        const ok = await confirmDialog({
          title: `Zu Block „${req.targetName}“ springen?`,
          lines: leavingLine ? [leavingLine] : [],
          confirmLabel: 'Springen',
        });
        if (!ok) return;
      }
      store.dispatch(E.BLOCK_JUMP, mode ? { index, mode } : { index });
    },

    /** „Block neu starten“ (4.9). */
    async restartBlock() {
      const req = q.restartRequirement(state());
      if (!req.available) return;
      if (req.needsConfirm) {
        const ok = await confirmDialog({
          title: 'Block neu starten?',
          lines: ['Das laufende Spiel beginnt wieder mit voller Spieldauer und wartet auf den Pfiff.'],
          confirmLabel: 'Neu starten',
          variant: 'danger',
        });
        if (!ok) return;
      }
      store.dispatch(E.BLOCK_RESTART);
    },

    undo() {
      store.dispatch(E.UNDO);
    },

    /** Plan laden und Turnier beginnen (4.2). */
    async loadPlan(planId) {
      let plan;
      try {
        plan = await platform.plans.read(planId);
      } catch (error) {
        showBanner(`Plan konnte nicht gelesen werden: ${error.message}`);
        return;
      }
      const { errors, warnings } = validatePlan(plan);
      if (errors.length > 0) {
        await openDialog({
          title: 'Plan kann nicht geladen werden',
          lines: errors.slice(0, 8).map((e) => e.message),
          actions: [],
          cancelLabel: 'Schließen',
        });
        return;
      }
      if (q.hasTournament(state())) {
        const ok = await confirmDialog({
          title: 'Laufendes Turnier beenden?',
          lines: [`„${q.tournamentName(state())}“ wird beendet, bevor „${plan.name}“ geladen wird.`],
          confirmLabel: 'Turnier beenden und laden',
          variant: 'danger',
        });
        if (!ok) return;
        store.dispatch(E.TOURNAMENT_END);
      }
      store.dispatch(E.TOURNAMENT_LOAD, { planId, plan });
      for (const warning of warnings) showBanner(warning.message);
    },

    /** Turnier beenden (4.10). Phase 2 ergänzt die Speicher-Rückfrage für Korrekturen. */
    async endTournament() {
      if (!q.hasTournament(state())) return;
      const ok = await confirmDialog({
        title: 'Turnier beenden?',
        lines: ['Alle Durchläufe dieses Turniers werden gelöscht. Danach ist kein Plan geladen.'],
        confirmLabel: 'Turnier beenden',
        variant: 'danger',
      });
      if (ok) store.dispatch(E.TOURNAMENT_END);
    },
  };

  return actions;
}
