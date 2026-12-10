// Hauptansicht des aktiven Blocks (Spezifikation 6, 10, 10.1).
// Zeigt an und nimmt Eingaben entgegen; alle Werte kommen aus queries.js.

import * as q from '../core/queries.js';
import {
  INTERVAL_MAX_S, INTERVAL_MIN_S, MINUTE_MS, SyncDirection,
} from '../core/time.js';
import { button, el, setDisabled, setFieldValue, setHidden, setText, timeField } from './dom.js';
import {
  blockTypeLabel, formatCountdown, formatDeviation, formatDuration, formatElapsed, formatGameClock, formatInterval,
  formatMinutes, formatShortSpan, formatTimeOfDay, timerStatusLabel,
} from './format.js';

const INTERVAL_CHOICES = [15, 20, 30, 40, 45, 50, 60, 70, 75, 80, 90, 100, 105, 120, 150, 180, 210, 240, 270, 300];
/** Länge von „MM:SS“; längere Anzeigen (z. B. „1:05:00“, „180:00“) bekommen eine kleinere Schrift. */
const SHORT_TIME_LENGTH = 5;
const REMAINING_HELP = 'Bestätigen, wenn die Tafel auf diesen Wert springt';
/**
 * Breite der Hauptzeit, mit der die CSS-Formel rechnet: Schriftgröße = 1,9 × Breite / Zeichenzahl,
 * davon 95 % für den Text (styles.css). Ergibt Zeichenzahl / 2 em; Segoe UI liegt darunter.
 */
const ALLOWED_EM_PER_CHAR = 0.5;

function intervalOptions(current) {
  const values = new Set(INTERVAL_CHOICES);
  if (current !== null && current >= INTERVAL_MIN_S && current <= INTERVAL_MAX_S) values.add(current);
  return [...values].sort((a, b) => a - b);
}

/**
 * @param {ReturnType<import('./actions.js').createActions>} actions
 */
export function createMainView(actions) {
  // --- Kopf des Blocks
  const typeBadge = el('span', { class: 'type-badge' });
  const blockName = el('h2', { class: 'block-name', dataset: { testid: 'block-name' } });
  const statusLabel = el('span', { class: 'status-label', dataset: { testid: 'status-label' } });

  // --- Hauptzeit
  const mainTime = el('div', { class: 'main-time', dataset: { testid: 'main-time' } });
  const gameInfo = el('div', { class: 'game-info', dataset: { testid: 'game-info' } });
  const lineChange = el('div', { class: 'line-change', dataset: { testid: 'next-line-change' } });
  const deviationHint = el('p', { class: 'deviation-hint' });
  const clockBlockInfo = el('p', { class: 'clock-block-info' });
  const plannedLabel = el('span', { class: 'planned-label', dataset: { testid: 'planned-start' } });

  // --- Zeitplan (6.1, 6.2)
  const timingText = el('span', { dataset: { testid: 'next-timing' } });
  const deviationText = el('span', { class: 'deviation', dataset: { testid: 'deviation' } });
  const scheduleLine = el('div', { class: 'schedule-line' }, [timingText, deviationText]);

  // --- Pause anpassen (4.3)
  const endField = timeField({
    label: 'Ende auf HH:MM', placeholder: 'HH:MM', testid: 'clock-end-field',
    onCommit: (text) => { if (actions.setClockBlockEnd(text)) endField.value = ''; },
  });
  const adjustPanel = el('section', { class: 'panel adjust-panel', dataset: { testid: 'adjust-panel' } }, [
    el('span', { class: 'field-label', text: 'Pause anpassen' }),
    button('−5 min', () => actions.adjustClockBlock(-5), { class: 'correction-button', testid: 'clock-minus5' }),
    button('+5 min', () => actions.adjustClockBlock(5), { class: 'correction-button', testid: 'clock-plus5' }),
    el('span', { class: 'field-label', text: 'Ende auf' }),
    endField,
    button('Setzen', () => { if (actions.setClockBlockEnd(endField.value)) endField.value = ''; }, {
      class: 'correction-button', testid: 'clock-end-set',
    }),
  ]);

  // --- Große Taste und Sync
  // Unterbrechung nach Neustart bzw. Standby (9.1, 9.2).
  const interruptionText = el('span', { dataset: { testid: 'interruption-text' } });
  const interruptionHint = el('div', { class: 'interruption-hint', dataset: { testid: 'interruption' } }, [
    interruptionText,
    button('×', () => actions.dismissInterruption(), { class: 'banner-close', title: 'Hinweis schließen', testid: 'interruption-dismiss' }),
  ]);

  const primary = button('', () => actions.primary(), { class: 'primary-button', testid: 'primary' });
  // Sync ▼ ist der Normalfall (App geht nach), Sync ▲ für eine vorgehende App (5.3).
  const syncButton = button('Sync ▼', () => actions.sync(SyncDirection.DOWN), {
    class: 'sync-button', testid: 'sync', title: 'Taste S – App geht nach: auf den 10-s-Wert darunter',
  });
  const syncUpButton = button('▲', () => actions.sync(SyncDirection.UP), {
    class: 'sync-up-button', testid: 'sync-up', title: 'Shift+S – App geht vor: auf den 10-s-Wert darüber',
  });
  const syncRow = el('div', { class: 'sync-row' }, [syncButton, syncUpButton]);

  // --- Zeitkorrektur
  const corrections = el('div', { class: 'corrections' }, [
    ...[-30, -10, -1, 1, 10, 30].map((s) => button(`${s > 0 ? '+' : '−'}${Math.abs(s)} s`, () => actions.adjust(s), {
      class: 'correction-button', testid: `adjust-${s}`,
    })),
  ]);
  const remainingField = timeField({
    label: 'Restzeit absolut',
    testid: 'remaining-field',
    onCommit: (text) => { if (actions.setRemaining(text)) remainingField.value = ''; },
  });
  // Der Hilfetext entfällt bei schmaler Hauptspalte (styles.css) und bleibt dann als Tooltip.
  remainingField.title = REMAINING_HELP;
  const remainingSet = button('Setzen', () => {
    if (actions.setRemaining(remainingField.value)) remainingField.value = '';
  }, { class: 'correction-button', testid: 'remaining-set', title: REMAINING_HELP });
  const absolute = el('div', { class: 'absolute-correction' }, [
    el('label', { class: 'field-label', text: 'Restzeit' }), remainingField, remainingSet,
    el('span', { class: 'field-help', text: REMAINING_HELP }),
  ]);
  const correctionPanel = el('section', { class: 'panel correction-panel' }, [corrections, absolute]);

  // --- Einstellungen im Status stopped (4.4)
  const durationAll = el('input', { attrs: { type: 'checkbox' }, dataset: { testid: 'duration-all' } });
  const intervalAll = el('input', { attrs: { type: 'checkbox' }, dataset: { testid: 'interval-all' } });
  const durationField = timeField({
    label: 'Spieldauer',
    testid: 'duration-field',
    onCommit: (text) => actions.setDuration(text, durationAll.checked),
  });
  durationField.addEventListener('blur', () => { durationField.value = ''; });
  const intervalSelect = el('select', { class: 'interval-select', dataset: { testid: 'interval-select' } });
  intervalSelect.addEventListener('change', () => {
    const value = intervalSelect.value === 'off' ? null : Number(intervalSelect.value);
    actions.setInterval(value, intervalAll.checked);
    intervalSelect.blur();
  });
  let renderedIntervalOptions = '';

  // „für alle folgenden Spiele übernehmen“ (4.4, 4.12) gilt je Wert und nur für
  // Änderungen, solange es angehakt ist. Anhaken übernimmt den aktuellen Wert als
  // Vorgabe; Abhaken hebt eine Vorgabe nicht auf (dafür „Vorgabe aufheben“).
  // Bei jedem neuen Spiel ist es zunächst aus, damit eine einmalige Abweichung
  // nicht versehentlich für alle Spiele gilt.
  durationAll.addEventListener('change', () => {
    if (durationAll.checked && lastClock) actions.setDuration(formatDuration(lastClock.durationMs), true);
    durationAll.blur();
  });
  intervalAll.addEventListener('change', () => {
    if (intervalAll.checked && lastClock) actions.setInterval(lastClock.intervalSeconds, true);
    intervalAll.blur();
  });
  const durationAllLabel = el('span', { text: 'für alle folgenden Spiele übernehmen' });
  const intervalAllLabel = el('span', { text: 'für alle folgenden Spiele übernehmen' });
  let settingsRunId = null;

  const settingsPanel = el('section', { class: 'panel settings-panel', dataset: { testid: 'settings' } }, [
    el('div', { class: 'setting-row' }, [
      el('span', { class: 'field-label', text: 'Spieldauer' }),
      button('−1 min', () => actions.stepDuration(-MINUTE_MS, durationAll.checked), { class: 'step-button', testid: 'duration-minus' }),
      durationField,
      button('+1 min', () => actions.stepDuration(MINUTE_MS, durationAll.checked), { class: 'step-button', testid: 'duration-plus' }),
      el('label', { class: 'check' }, [durationAll, durationAllLabel]),
    ]),
    el('div', { class: 'setting-row' }, [
      el('span', { class: 'field-label', text: 'Reihenzeit' }),
      intervalSelect,
      el('label', { class: 'check' }, [intervalAll, intervalAllLabel]),
    ]),
  ]);

  // --- Laufzeitvorgabe (4.12)
  const defaultsText = el('span', { dataset: { testid: 'defaults-text' } });
  const defaultsPanel = el('div', { class: 'defaults-line' }, [
    defaultsText,
    button('Vorgabe aufheben', () => { actions.clearDefault('duration'); actions.clearDefault('interval'); }, {
      class: 'small-button', testid: 'defaults-clear',
    }),
  ]);

  // --- Blockwechsel, räumlich getrennt von der großen Taste (10.1)
  const nextButton = button('Nächster Block', () => actions.nextBlock(), { class: 'nav-button', testid: 'next-block' });
  const restartButton = button('Block neu starten', () => actions.restartBlock(), { class: 'nav-button danger', testid: 'restart-block' });
  const undoButton = button('', () => actions.undo(), { class: 'nav-button undo-button', testid: 'undo' });

  // Hauptzeit und große Taste bilden eine Einheit: im Querformat nebeneinander
  // (16:9 ohne Scrollen), im Hochformat untereinander (styles.css).
  const hero = el('div', { class: 'hero' }, [
    el('div', { class: 'time-column' }, [mainTime, gameInfo, lineChange, clockBlockInfo]),
    el('div', { class: 'primary-row' }, [primary, syncRow]),
  ]);

  const root = el('section', { class: 'main-view', dataset: { testid: 'main-view' } }, [
    el('div', { class: 'block-head' }, [typeBadge, blockName, statusLabel, plannedLabel]),
    hero,
    scheduleLine,
    defaultsPanel,
    deviationHint,
    interruptionHint,
    adjustPanel,
    settingsPanel,
    correctionPanel,
    el('div', { class: 'nav-row' }, [nextButton, restartButton, undoButton]),
  ]);

  let lastClock = null;

  // Hauptzeit an die Systemschrift anpassen: Das Verhältnis Textbreite zu Schriftgröße
  // hängt nur von Schrift und Zeichenzahl ab (Ziffern mit fester Breite), nicht von der
  // Fenstergröße. Gemessen wird deshalb nur bei neuer Zeichenzahl und nach einer
  // Größenänderung des Fensters (falls sich dabei die Schrift ändert), nie je Bild.
  let fittedLength = null;
  window.addEventListener('resize', () => { fittedLength = null; });

  function fitMainTime(chars) {
    if (fittedLength === chars) return;
    const fontSize = parseFloat(getComputedStyle(mainTime).fontSize);
    const range = document.createRange();
    range.selectNodeContents(mainTime);
    const textWidth = range.getBoundingClientRect().width;
    if (!(fontSize > 0 && textWidth > 0)) return; // gerade nicht sichtbar: beim nächsten Bild
    const fit = Math.min(1, (chars * ALLOWED_EM_PER_CHAR) / (textWidth / fontSize));
    mainTime.style.setProperty('--fit', fit.toFixed(3));
    mainTime.dataset.fit = fit.toFixed(3);
    fittedLength = chars;
  }

  function renderSettings(state, clock) {
    const runId = q.activeRunId(state);
    if (runId !== settingsRunId) {
      settingsRunId = runId;
      durationAll.checked = false;
      intervalAll.checked = false;
    }
    setText(durationAllLabel, `für alle folgenden Spiele übernehmen (${formatDuration(clock.durationMs)})`);
    setText(intervalAllLabel, `für alle folgenden Spiele übernehmen (${formatInterval(clock.intervalSeconds)})`);
    setFieldValue(durationField, '');
    durationField.placeholder = formatDuration(clock.durationMs);

    const options = intervalOptions(clock.intervalSeconds);
    const signature = options.join(',');
    if (signature !== renderedIntervalOptions) {
      intervalSelect.replaceChildren(
        el('option', { text: 'aus', attrs: { value: 'off' } }),
        ...options.map((s) => el('option', { text: `${s} s`, attrs: { value: String(s) } })),
      );
      renderedIntervalOptions = signature;
    }
    setFieldValue(intervalSelect, clock.intervalSeconds === null ? 'off' : String(clock.intervalSeconds));
  }

  function renderSchedule(state, now) {
    const timing = q.nextBlockTiming(state, now.wall);
    const target = timing.name === null ? 'Turnierende' : `Nächster Block: ${timing.name}`;
    const when = timing.overdue ? `überfällig ${formatCountdown(timing.remainingMs)}` : `in ${formatCountdown(timing.remainingMs)}`;
    setText(timingText, `${target} · geplant ${formatTimeOfDay(timing.plannedStartMs)} · ${when}`);
    timingText.classList.toggle('overdue', timing.overdue);

    const deviation = q.scheduleDeviation(state, now);
    const seconds = Math.round(deviation.deviationMs / 1000);
    let meaning = 'im Plan';
    if (seconds > 0) meaning = 'hinter dem Plan';
    if (seconds < 0) meaning = 'vor dem Plan';
    setText(deviationText, `Zeitplan: ${formatDeviation(deviation.deviationMs)} ${meaning}${deviation.forecast ? ' (Prognose)' : ''}`);
    deviationText.dataset.trend = seconds > 0 ? 'behind' : (seconds < 0 ? 'ahead' : 'on-time');
    deviationText.classList.toggle('forecast', deviation.forecast);
  }

  function renderInterruption(state) {
    const info = q.interruptionInfo(state);
    setHidden(interruptionHint, !info);
    if (!info) return;
    const cause = info.kind === q.InterruptionKind.STANDBY ? 'Standby' : 'Programm war geschlossen';
    const head = info.durationMs === null
      ? `Unterbrechung (${cause})`
      : `Unterbrechung: ${formatElapsed(info.durationMs)} (${cause})`;
    setText(interruptionText, info.gameWasRunning
      ? `${head} – Spieltimer pausiert. „Weiter“ drücken, sobald bereit, dann per Sync oder Korrektur auf die Stadionuhr abgleichen.`
      : `${head}.`);
  }

  function render(state, now) {
    const { mono } = now;
    const info = q.activeBlockInfo(state);
    if (!info) return;
    const clock = q.gameClock(state, mono);
    const countdown = q.clockCountdown(state, now.wall);
    lastClock = clock;
    const defaults = q.runtimeDefaults(state);

    root.dataset.blockType = info.type;
    root.dataset.status = clock ? clock.status : info.type;
    root.classList.toggle('overdue', Boolean(countdown?.overdue));
    renderInterruption(state);
    setText(typeBadge, blockTypeLabel(info.type));
    setText(blockName, info.name);
    setText(statusLabel, clock ? timerStatusLabel(clock.status) : (countdown.overdue ? 'überfällig' : ''));
    setText(plannedLabel, `geplant ${formatTimeOfDay(info.plannedStartMs)}`);

    // Hauptzeit: Restzeit bzw. Countdown bis zum nächsten Block im Uhrzeitblock (4.3)
    const mainText = clock ? formatGameClock(clock.remainingMs) : formatCountdown(countdown.remainingMs);
    setText(mainTime, mainText);
    // Lange Anzeigen (H:MM:SS) brauchen eine kleinere Schrift, damit sie in die Breite passen (styles.css).
    const chars = Math.max(mainText.length, SHORT_TIME_LENGTH);
    if (mainTime.dataset.chars !== String(mainText.length)) {
      mainTime.dataset.chars = String(mainText.length);
      mainTime.style.setProperty('--chars', String(chars));
      fittedLength = null;
    }
    fitMainTime(chars);
    renderSchedule(state, now);
    setHidden(adjustPanel, Boolean(clock));
    primary.classList.toggle('attention', Boolean(countdown?.overdue));

    // Vor dem Anpfiff zeigen die Einstellungen Spieldauer und Reihenzeit selbst.
    setHidden(gameInfo, !clock || clock.settingsEditable);
    if (clock) {
      setText(gameInfo, `Spieldauer ${formatDuration(clock.durationMs)} · Reihenzeit ${formatInterval(clock.intervalSeconds)}`);
      setText(deviationHint, clock.remainingDiffersFromDuration
        ? `Restzeit weicht von der Spieldauer ab. Einstieg in ein laufendes Spiel: Start drücken, wenn die Tafel auf ${formatGameClock(clock.remainingMs)} springt.`
        : '');
    } else {
      setText(gameInfo, '');
      setText(deviationHint, '');
    }
    setHidden(deviationHint, !clock?.remainingDiffersFromDuration);
    root.classList.toggle('differs', Boolean(clock?.remainingDiffersFromDuration));

    // Nächster Reihenwechsel (5.6)
    setHidden(lineChange, !clock);
    if (clock) {
      const nextChange = q.nextLineChange(state, mono);
      setText(lineChange, nextChange
        ? `Nächster Wechsel: ${formatGameClock(nextChange.markMs)} (in ${formatShortSpan(nextChange.inMs)})`
        : 'Nächster Wechsel: –');
    }

    setHidden(clockBlockInfo, Boolean(clock));
    setText(clockBlockInfo, countdown?.name
      ? `bis zum Beginn von „${countdown.name}“`
      : 'bis zum geplanten Turnierende – Abschluss über „Turnier beenden“');

    // Laufzeitvorgabe
    const parts = [];
    if (defaults.durationMs !== null) parts.push(formatMinutes(defaults.durationMs));
    if (defaults.hasInterval) parts.push(`Reihenzeit ${formatInterval(defaults.intervalSeconds)}`);
    setHidden(defaultsPanel, parts.length === 0);
    setText(defaultsText, `Ab jetzt alle Spiele: ${parts.join(' · ')}`);

    // Große Taste
    const primaryInfo = q.primaryButton(state, mono);
    const labels = {
      [q.PrimaryAction.START]: 'Start',
      [q.PrimaryAction.PAUSE]: 'Pause',
      [q.PrimaryAction.RESUME]: 'Weiter',
      [q.PrimaryAction.NEXT_BLOCK]: `Weiter zu: ${primaryInfo.targetName}`,
    };
    setText(primary, labels[primaryInfo.action] ?? (clock ? timerStatusLabel(clock.status) : 'Letzter Block'));
    primary.dataset.action = primaryInfo.action;

    // Sync und Korrektur nur in Spielblöcken
    setHidden(syncRow, !clock);
    const syncUnavailable = !q.syncAvailability(state, mono).available;
    syncButton.classList.toggle('unavailable', syncUnavailable);
    syncUpButton.classList.toggle('unavailable', syncUnavailable);
    setHidden(correctionPanel, !clock);

    setHidden(settingsPanel, !clock?.settingsEditable);
    if (clock?.settingsEditable) renderSettings(state, clock);

    // Blockwechsel
    setDisabled(nextButton, !q.nextBlockRequirement(state, mono).available);
    setHidden(restartButton, !q.restartRequirement(state).available);
    const undoMs = q.undoRemainingMs(state, mono);
    setHidden(undoButton, undoMs === 0);
    setText(undoButton, `Rückgängig (${Math.ceil(undoMs / 1000)} s)`);
  }

  return { root, render };
}
