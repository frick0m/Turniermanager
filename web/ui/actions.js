// Bedienaktionen: übersetzt Eingaben in Rückfragen und Kern-Ereignisse.
// Enthält keine Fachregeln – Verfügbarkeit und nötige Rückfragen liefert der
// Kern über queries.js, die Ausführung prüft er selbst noch einmal.

import { EventType as E } from '../core/events.js';
import * as q from '../core/queries.js';
import { planStartDate, planStartTime, validatePlan, withStartDate } from '../core/plan.js';
import { localDateString, parsePlannedStart, timeOnTournamentDay } from '../core/schedule.js';
import {
  MINUTE_MS, parseClockInput, REMAINING_MAX_MS, SECOND_MS, SyncDirection, isValidGameDuration,
} from '../core/time.js';
import { confirmDialog, messageDialog, openDialog } from './dialog.js';
import {
  formatDuration, formatGameClock, formatInterval, formatLongDate, parseTimeInput,
} from './format.js';

function planDateLabel(plan) {
  const start = parsePlannedStart(plan.plannedStart);
  return formatLongDate(new Date(start.year, start.month - 1, start.day).getTime());
}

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

    /** Sync ▼ bzw. ▲ (5.3). @param {string} [direction] SyncDirection, Standard ▼ */
    sync(direction = SyncDirection.DOWN) {
      const availability = q.syncAvailability(state(), mono());
      if (availability.available) store.dispatch(E.SYNC, { direction });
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
        showHint('Ungültige Restzeit – bitte MMSS eingeben, z. B. 1730 für 17:30 (höchstens 180:00)');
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

    /** Pause anpassen: Zielzeitpunkt um ±Minuten verschieben (4.3). */
    adjustClockBlock(deltaMinutes) {
      const countdown = q.clockCountdown(state(), clock.now().wall);
      if (!countdown) return;
      actions.moveClockBlockEnd(countdown.plannedStartMs + deltaMinutes * MINUTE_MS);
    },

    /** Pause anpassen: „Ende auf HH:MM setzen“ (4.3). @returns {boolean} übernommen */
    setClockBlockEnd(text) {
      const time = parseTimeInput(text);
      const plan = q.tournamentPlan(state());
      if (!time || !plan) {
        showHint('Ungültige Uhrzeit – bitte HHMM eingeben, z. B. 1730');
        return false;
      }
      return actions.moveClockBlockEnd(timeOnTournamentDay(plan, time));
    },

    moveClockBlockEnd(targetMs) {
      const preview = q.clockBlockEndPreview(state(), targetMs);
      if (!preview.possible) {
        showHint(preview.error);
        return false;
      }
      store.dispatch(E.CLOCK_BLOCK_SET_END, { targetMs });
      // Neu entstandene zeitliche Konflikte (z. B. Überschneidung) melden (3.2, 8.3).
      for (const warning of preview.warnings) showBanner(warning.message);
      return true;
    },

    /**
     * Datumsprüfung (4.2): Fällt das Datum des Plans nicht auf heute, wird
     * nachgefragt. @returns {Promise<object|null>} zu ladender Plan oder null bei Abbruch
     */
    async checkPlanDate(plan) {
      const wall = clock.now().wall;
      if (!q.planNeedsDateCheck(plan, wall)) return plan;
      const choice = await openDialog({
        title: 'Plan ist für einen anderen Tag',
        lines: [
          `„${plan.name}“ ist geplant für ${planDateLabel(plan)}, heute ist ${formatLongDate(wall)}.`,
          'Für einen Probelauf kann der Plan auch unverändert geladen werden.',
        ],
        actions: [
          { label: 'Datum auf heute setzen', value: 'today' },
          { label: 'Unverändert laden', value: 'keep' },
        ],
      });
      if (choice === 'today') return withStartDate(plan, localDateString(wall));
      if (choice === 'keep') return plan;
      return null;
    },

    /**
     * Speicher-Rückfrage bei nicht gespeicherten Korrekturen (8.3, 12).
     * @returns {Promise<boolean>} true = fortfahren (gespeichert oder verworfen), false = abbrechen
     */
    async askToSaveCorrections() {
      if (!q.hasUnsavedCorrections(state())) return true;
      const plan = q.planForSaving(state());
      const planId = q.tournamentPlanId(state());
      const { errors } = validatePlan(plan);
      if (errors.length > 0) {
        const choice = await openDialog({
          title: 'Speichern nicht möglich',
          lines: [
            'Die Korrekturen von heute können nicht als Plandatei gespeichert werden:',
            ...errors.slice(0, 5).map((e) => e.message),
          ],
          actions: [{ label: 'Korrekturen verwerfen und fortfahren', value: 'discard', variant: 'danger' }],
        });
        return choice === 'discard';
      }
      const choice = await openDialog({
        title: 'Korrekturen in Plandatei speichern?',
        lines: [
          q.planFileMissing(state())
            ? `Die Plandatei „${planId}“ fehlt; sie wird beim Speichern neu angelegt.`
            : `Die Turnierkopie enthält Korrekturen, die noch nicht in „${planId}“ stehen.`,
        ],
        actions: [
          { label: 'Korrekturen speichern', value: 'save' },
          { label: 'Verwerfen', value: 'discard', variant: 'danger' },
        ],
      });
      if (choice === 'save') {
        try {
          await platform.plans.write(planId, plan);
          return true;
        } catch (error) {
          await messageDialog({ title: 'Speichern fehlgeschlagen', lines: [error.message] });
          return false;
        }
      }
      return choice === 'discard';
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
      const { errors } = validatePlan(plan);
      if (errors.length > 0) {
        await messageDialog({ title: 'Plan kann nicht geladen werden', lines: errors.slice(0, 8).map((e) => e.message) });
        return;
      }
      if (q.hasTournament(state())) {
        const ok = await confirmDialog({
          title: 'Laufendes Turnier beenden?',
          lines: [`„${q.tournamentName(state())}“ wird beendet, bevor „${plan.name}“ geladen wird.`],
          confirmLabel: 'Turnier beenden',
          variant: 'danger',
        });
        if (!ok || !(await actions.askToSaveCorrections())) return;
      }
      const toLoad = await actions.checkPlanDate(plan);
      if (!toLoad) return;
      if (q.hasTournament(state())) store.dispatch(E.TOURNAMENT_END);
      store.dispatch(E.TOURNAMENT_LOAD, { planId, plan: toLoad, reference: plan });
      actions.reportPlanWarnings();
    },

    reportPlanWarnings() {
      const plan = q.tournamentPlan(state());
      if (!plan) return;
      for (const warning of validatePlan(plan, { running: true }).warnings) showBanner(warning.message);
    },

    /**
     * „Turnier zurücksetzen“ (4.10): verwirft Durchläufe und Laufzeitvorgaben,
     * beginnt mit Datumsprüfung und Einstiegsblock nach Uhrzeit neu. Die Quelle
     * wird nur abgefragt, wenn sich Turnierkopie und Plandatei unterscheiden.
     */
    async resetTournament() {
      if (!q.hasTournament(state())) return;
      const differs = q.hasUnsavedCorrections(state());
      const lines = ['Alle Durchläufe und Laufzeitvorgaben werden verworfen. Danach gilt wieder der Einstieg nach Uhrzeit.'];
      const choice = await openDialog({
        title: 'Turnier zurücksetzen?',
        lines: differs ? [...lines, 'Die Turnierkopie unterscheidet sich von der Plandatei. Womit soll neu begonnen werden?'] : lines,
        actions: differs
          ? [
            { label: 'Mit den Korrekturen von heute', value: 'copy', variant: 'danger' },
            { label: 'Mit der gespeicherten Plandatei', value: 'file', variant: 'danger' },
          ]
          : [{ label: 'Zurücksetzen', value: 'file', variant: 'danger' }],
      });
      if (!choice) return;
      await actions.startOver(choice === 'copy');
    },

    /**
     * Neu beginnen mit Plandatei bzw. Turnierkopie, Datumsprüfung und Einstieg
     * nach Uhrzeit (4.2, 4.10). Fehlt die Plandatei, gilt die Kopie mit Hinweis (8.3).
     * @returns {Promise<boolean>} neu begonnen
     */
    async startOver(useCopy) {
      const planId = q.tournamentPlanId(state());
      let file = null;
      try {
        file = await platform.plans.read(planId);
      } catch {
        showBanner(`Plandatei „${planId}“ nicht gefunden – die Turnierkopie wird verwendet.`);
      }
      const source = q.resetSource(state(), file, useCopy);
      // Die Kopie wird wie im laufenden Turnier geprüft (zeitliche Konflikte sind Warnungen, 8.3).
      const { errors } = validatePlan(source.plan, { running: source.fromCopy });
      if (errors.length > 0) {
        await messageDialog({
          title: source.fromCopy ? 'Turnierkopie fehlerhaft' : 'Plandatei fehlerhaft',
          lines: ['Damit kann nicht neu begonnen werden:', ...errors.slice(0, 5).map((e) => e.message)],
        });
        return false;
      }
      const toLoad = await actions.checkPlanDate(source.plan);
      if (!toLoad) return false;
      try {
        store.dispatch(E.TOURNAMENT_LOAD, { planId, ...source, plan: toLoad });
      } catch (error) {
        await messageDialog({ title: 'Neu beginnen nicht möglich', lines: [error.message] });
        return false;
      }
      actions.reportPlanWarnings();
      return true;
    },

    /**
     * Nach der Wiederherstellung (4.2, 9.1): Stammt der gespeicherte Stand von
     * einem anderen Kalendertag, wird gefragt. Fokus auf „Neu beginnen“, weil ein
     * Turnier nicht über Mitternacht geht; Escape bzw. „Fortsetzen“ behält den Stand.
     */
    async askAfterRestore(savedAt) {
      for (;;) {
        const choice = await openDialog({
          title: 'Gespeicherter Stand ist von einem anderen Tag',
          lines: [
            `„${q.tournamentName(state())}“ wurde zuletzt am ${formatLongDate(savedAt)} gespeichert, heute ist ${formatLongDate(clock.now().wall)}.`,
            '„Neu beginnen“ startet das Turnier mit der Plandatei neu. „Fortsetzen“ übernimmt den gespeicherten Stand.',
          ],
          actions: [{ label: 'Neu beginnen', value: 'restart' }],
          cancelLabel: 'Fortsetzen',
          focusValue: 'restart',
        });
        if (choice !== 'restart') {
          await actions.continueRestored();
          return;
        }
        // Speicher-Rückfrage bei Korrekturen (8.3); Abbrechen führt zur Frage zurück.
        if (await actions.askToSaveCorrections() && await actions.startOver(false)) return;
      }
    },

    /** „Fortsetzen“: Stand behalten, danach die Datumsprüfung (4.2). */
    async continueRestored() {
      const plan = q.tournamentPlan(state());
      if (!plan) return;
      const checked = await actions.checkPlanDate(plan);
      if (checked && checked !== plan) store.dispatch(E.TOURNAMENT_SET_DATE, { date: planStartDate(checked) });
    },

    /** Hinweis zur Unterbrechung ausblenden (9.1). */
    dismissInterruption() {
      store.dispatch(E.INTERRUPTION_DISMISS);
    },

    /** „Turnier beenden“ (4.10) mit Speicher-Rückfrage (8.3). */
    async endTournament() {
      if (!q.hasTournament(state())) return;
      const ok = await confirmDialog({
        title: 'Turnier beenden?',
        lines: ['Alle Durchläufe dieses Turniers werden gelöscht. Danach ist kein Plan geladen.'],
        confirmLabel: 'Turnier beenden',
        variant: 'danger',
      });
      if (!ok || !(await actions.askToSaveCorrections())) return;
      store.dispatch(E.TOURNAMENT_END);
    },

    /**
     * Plankorrektur übernehmen (8.3): genau eine Bestätigung; ändert sich die
     * Startuhrzeit und gibt es feste Uhrzeiten, enthält sie die Frage zum Mitverschieben (3.2).
     * @returns {Promise<boolean>} übernommen
     */
    async applyCorrection(corrected) {
      const current = q.tournamentPlan(state());
      if (!current) return false;
      const timeChanged = planStartTime(current) !== planStartTime(corrected);
      const askShift = q.correctionNeedsShiftQuestion(state(), corrected);

      const keep = q.checkCorrection(state(), corrected, { shiftFixedTimes: false });
      const shift = askShift ? q.checkCorrection(state(), corrected, { shiftFixedTimes: true }) : keep;
      if (keep.errors.length > 0 && shift.errors.length > 0) {
        await messageDialog({ title: 'Korrektur nicht möglich', lines: keep.errors.slice(0, 8).map((e) => e.message) });
        return false;
      }
      const lines = ['Die Turnierkopie wird ersetzt. Spieluhr, Durchläufe und Laufzeitvorgaben bleiben unverändert.'];
      if (planStartDate(current) !== planStartDate(corrected) || timeChanged) {
        lines.push(`Neuer Turnierstart: ${planDateLabel(corrected)}, ${planStartTime(corrected)} Uhr.`);
      }
      const choice = await openDialog({
        title: 'In laufendes Turnier übernehmen?',
        lines: askShift
          ? [...lines, 'Die Startuhrzeit ändert sich. Sollen die festen Uhrzeiten um denselben Betrag mitverschoben werden?']
          : lines,
        actions: askShift
          ? [
            ...(shift.errors.length === 0 ? [{ label: 'Übernehmen, feste Uhrzeiten mitverschieben', value: 'shift' }] : []),
            ...(keep.errors.length === 0 ? [{ label: 'Übernehmen, feste Uhrzeiten beibehalten', value: 'keep' }] : []),
          ]
          : [{ label: 'Übernehmen', value: 'keep' }],
      });
      if (!choice) return false;
      const shiftFixedTimes = choice === 'shift';
      store.dispatch(E.CORRECTION_APPLY, { plan: corrected, shiftFixedTimes });
      for (const warning of (shiftFixedTimes ? shift : keep).warnings) showBanner(warning.message);
      return true;
    },
  };

  return actions;
}
