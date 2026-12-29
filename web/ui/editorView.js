// Planeditor (Spezifikation 8.2) und Plankorrektur während des Turniers (8.3).
//
// Der Editor bearbeitet einen Entwurf (lokaler Oberflächenzustand). Alle
// Bearbeitungsschritte stammen aus core/planEditing.js, Prüfung und Zeiten aus
// dem Kern. Einfache Feldänderungen aktualisieren nur abgeleitete Anzeigen
// (Zeiten, Hinweise); strukturelle Änderungen bauen die Blockliste neu auf.

import * as q from '../core/queries.js';
import * as edit from '../core/planEditing.js';
import {
  BlockType, blockEndSignal, planGameEndSignal, planStartDate, planStartTime, validatePlan,
} from '../core/plan.js';
import {
  computeScheduleIfPossible, endsAtFixedStart, localDateString, scheduledMinutes,
} from '../core/schedule.js';
import { INTERVAL_MAX_S, INTERVAL_MIN_S } from '../core/time.js';
import { confirmDialog } from './dialog.js';
import {
  button, checkboxField, el, selectField, setDisabled, setHidden, setText, textField, timeField,
} from './dom.js';
import {
  blockTypeLabel, formatPlanDate, formatTimeOfDay, parsePlanDate, parseTimeInput,
} from './format.js';
import { createControlBar } from './controlBar.js';

const INTERVAL_CHOICES = [15, 20, 30, 40, 45, 50, 60, 70, 75, 80, 90, 100, 105, 120, 150, 180, 210, 240, 270, 300];

function intervalOptions(current) {
  const values = new Set(INTERVAL_CHOICES);
  if (Number.isInteger(current) && current >= INTERVAL_MIN_S && current <= INTERVAL_MAX_S) values.add(current);
  return [
    { value: 'off', label: 'aus' },
    ...[...values].sort((a, b) => a - b).map((s) => ({ value: String(s), label: `${s} s` })),
  ];
}

const intervalValue = (seconds) => (seconds === null || seconds === undefined ? 'off' : String(seconds));
const parseIntervalValue = (value) => (value === 'off' ? null : Number(value));

const GAME_END_SIGNAL_HELP = 'Aus, wenn die Stadionuhr bei 00:00 selbst eine Sirene auslöst';
const onOff = (value) => (value ? 'an' : 'aus');

const TYPE_OPTIONS = [BlockType.GAME, BlockType.PAUSE, BlockType.PENALTY]
  .map((type) => ({ value: type, label: blockTypeLabel(type) }));

const START_OPTIONS = [
  { value: 'after', label: 'im Anschluss' },
  { value: 'fixed', label: 'feste Uhrzeit' },
];

/** Ganze Minuten aus einem Ziffernfeld; null wenn keine ganze Zahl. */
function parseMinutes(text) {
  const value = String(text ?? '').trim();
  return /^\d{1,3}$/.test(value) ? Number(value) : null;
}

/**
 * @param {object} deps
 * @param {{ getState(): object }} deps.store
 * @param {{ now(): { mono:number, wall:number } }} deps.clock
 * @param {ReturnType<import('./actions.js').createActions>} deps.actions
 * @param {ReturnType<import('./planFiles.js').createPlanFiles>} deps.planFiles
 * @param {(message:string) => void} deps.showHint
 * @param {() => void} deps.onClose
 */
export function createEditorView({ store, clock, actions, planFiles, showHint, onClose }) {
  let mode = 'file'; // 'file' | 'correction'
  let planId = null;
  let draft = null;
  let savedJson = '';
  let context = null; // Korrekturkontext (8.3)
  let rows = [];

  // ------------------------------------------------------------ Gerüst
  const title = el('h2', { class: 'editor-title', dataset: { testid: 'editor-title' } });
  const saveButton = button('Speichern', () => save(), { class: 'editor-button primary', testid: 'editor-save' });
  const saveAsButton = button('Unter neuem Namen speichern', () => saveAs(), { class: 'editor-button', testid: 'editor-save-as' });
  const applyButton = button('In laufendes Turnier übernehmen', () => applyCorrection(), { class: 'editor-button primary', testid: 'editor-apply' });
  const closeButton = button('Schließen', () => close(), { class: 'editor-button', testid: 'editor-close' });

  const infoSection = el('section', { class: 'panel editor-info' });
  const planIssues = el('ul', { class: 'issues plan-issues', dataset: { testid: 'plan-issues' } });
  const blockList = el('ol', { class: 'editor-blocks', dataset: { testid: 'editor-blocks' } });
  const addRow = el('div', { class: 'editor-add' }, [
    button('+ Spielblock', () => structural(edit.addBlock(draft, BlockType.GAME)), { class: 'editor-button', testid: 'add-game' }),
    button('+ Pausenblock', () => structural(edit.addBlock(draft, BlockType.PAUSE)), { class: 'editor-button', testid: 'add-pause' }),
    button('+ Penaltyblock', () => structural(edit.addBlock(draft, BlockType.PENALTY)), { class: 'editor-button', testid: 'add-penalty' }),
  ]);
  const controlBar = createControlBar(actions);

  const root = el('section', { class: 'editor-view', dataset: { testid: 'editor' } }, [
    el('div', { class: 'editor-head' }, [title, el('span', { class: 'spacer' }), saveButton, saveAsButton, applyButton, closeButton]),
    infoSection,
    planIssues,
    blockList,
    addRow,
    controlBar.root,
  ]);

  const isCorrection = () => mode === 'correction';
  const isDirty = () => JSON.stringify(draft) !== savedJson;

  // ------------------------------------------------------ Turnierangaben
  function buildInfo() {
    const nameField = textField({
      value: draft.name, label: 'Name des Turniers', testid: 'plan-name',
      onCommit: (value) => update(edit.updatePlanInfo(draft, { name: value.trim() })),
    });
    const dateField = timeField({
      label: 'Datum', placeholder: 'TT.MM.JJJJ', allowed: /^[\d.]+$/, commitOnBlur: true, className: 'time-field date-field', testid: 'plan-date',
      onCommit: (value) => {
        const date = parsePlanDate(value);
        if (!date) { showHint('Ungültiges Datum – bitte TTMMJJJJ eingeben, z. B. 29122026'); dateField.value = formatPlanDate(planStartDate(draft)); return; }
        dateField.value = formatPlanDate(date);
        update(edit.updatePlanInfo(draft, { plannedStart: `${date}T${planStartTime(draft)}` }));
      },
    });
    dateField.value = formatPlanDate(planStartDate(draft));
    const timeInput = timeField({
      label: 'Startzeit', placeholder: 'HH:MM', commitOnBlur: true, testid: 'plan-time',
      onCommit: (value) => {
        const time = parseTimeInput(value);
        if (!time) { showHint('Ungültige Uhrzeit – bitte HHMM eingeben, z. B. 1730'); timeInput.value = planStartTime(draft); return; }
        timeInput.value = time;
        update(edit.updatePlanInfo(draft, { plannedStart: `${planStartDate(draft)}T${time}` }));
      },
    });
    timeInput.value = planStartTime(draft);

    const children = [
      el('label', { class: 'info-field wide' }, [el('span', { text: 'Name' }), nameField]),
      el('label', { class: 'info-field' }, [el('span', { text: 'Datum' }), dateField]),
      el('label', { class: 'info-field' }, [el('span', { text: 'Turnierstart' }), timeInput]),
    ];

    if (!isCorrection()) {
      // Standardwerte sind im Korrekturmodus ausgeblendet (8.3).
      const minutesField = timeField({
        label: 'Standard-Spieldauer (min)', placeholder: 'min', allowed: /^\d+$/, commitOnBlur: true, testid: 'default-minutes',
        onCommit: (value) => {
          const minutes = parseMinutes(value);
          if (minutes === null) { showHint('Bitte ganze Minuten eingeben'); minutesField.value = String(draft.defaultGameMinutes ?? 24); return; }
          update(edit.updatePlanInfo(draft, { defaultGameMinutes: minutes }));
        },
      });
      minutesField.value = String(draft.defaultGameMinutes ?? 24);
      const intervalSelect = selectField({
        options: intervalOptions(draft.defaultIntervalSeconds), value: intervalValue(draft.defaultIntervalSeconds === undefined ? 60 : draft.defaultIntervalSeconds),
        label: 'Standard-Reihenzeit', testid: 'default-interval',
        onChange: (value) => update(edit.updatePlanInfo(draft, { defaultIntervalSeconds: parseIntervalValue(value) })),
      });
      const endSignalCheck = checkboxField({
        checked: planGameEndSignal(draft), label: 'Standard-Endsignal', testid: 'default-endsignal',
        onChange: (checked) => update(edit.updatePlanInfo(draft, { defaultGameEndSignal: checked })),
      });
      endSignalCheck.title = GAME_END_SIGNAL_HELP;
      children.push(
        el('label', { class: 'info-field' }, [el('span', { text: 'Standard-Spieldauer (min)' }), minutesField]),
        el('label', { class: 'info-field' }, [el('span', { text: 'Standard-Reihenzeit' }), intervalSelect]),
        endSignalCheck,
        button('Standardwerte auf alle Spielblöcke anwenden', () => applyDefaults(), { class: 'editor-button', testid: 'apply-defaults' }),
      );
    }
    infoSection.replaceChildren(...children);
  }

  async function applyDefaults() {
    const differing = edit.gameBlocksDifferingFromDefaults(draft);
    if (differing.length === 0) {
      showHint('Alle Spielblöcke haben bereits die Standardwerte');
      return;
    }
    const ok = await confirmDialog({
      title: 'Standardwerte auf alle Spielblöcke anwenden?',
      lines: ['Folgende Spielblöcke haben abweichende Werte und werden überschrieben:', ...differing.map((b) => {
        const interval = b.intervalSeconds === null || b.intervalSeconds === undefined ? 'aus' : `${b.intervalSeconds} s`;
        return `• ${b.name}: ${b.durationMinutes} min, Reihenzeit ${interval}, Endsignal ${onOff(blockEndSignal(b))}`;
      })],
      confirmLabel: 'Anwenden',
    });
    if (ok) structural(edit.applyDefaultsToGameBlocks(draft));
  }

  // ------------------------------------------------------------ Blöcke
  /** In der Plankorrektur gesperrt (8.3)? */
  function isLockedBlock(block) {
    return isCorrection() && Boolean(block) && context.lockedBlockIds.includes(block.id);
  }

  function lockState(block, index) {
    if (!isCorrection()) return { locked: false, durationOnly: false, fixedPosition: false, label: '' };
    const locked = isLockedBlock(block);
    const durationOnly = context.activeClockBlockId === block.id;
    const fixedPosition = index <= context.activeIndex;
    let label = '';
    if (locked) label = index === context.activeIndex ? 'aktiv – gesperrt' : 'bereits gelaufen – gesperrt';
    else if (durationOnly && endsAtFixedStart(draft, index)) label = 'aktiv – Ende über die feste Uhrzeit des folgenden Blocks';
    else if (durationOnly) label = 'aktiv – nur Dauer änderbar';
    const affected = context.defaultsAffected[block.id];
    if (affected) {
      const parts = [affected.duration && 'Spieldauer', affected.interval && 'Reihenzeit'].filter(Boolean).join('/');
      label = `${label ? `${label} · ` : ''}Vorgabe aktiv – überschreibt ${parts}`;
    }
    return { locked, durationOnly, fixedPosition, label };
  }

  function buildRow(block, index) {
    const lock = lockState(block, index);
    const readOnly = lock.locked || lock.durationOnly;
    const times = el('span', { class: 'row-times' });
    const issues = el('ul', { class: 'issues' });

    const nameField = textField({
      value: block.name, label: 'Name', className: 'text-field row-name', testid: `row-name-${index}`,
      onCommit: (value) => update(edit.updateBlock(draft, index, { name: value.trim() })),
    });
    const typeSelect = selectField({
      options: TYPE_OPTIONS, value: block.type, label: 'Typ', testid: `row-type-${index}`,
      onChange: (value) => structural(edit.updateBlock(draft, index, { type: value })),
    });
    const durationField = timeField({
      label: 'Dauer (min)', placeholder: 'min', allowed: /^\d+$/, commitOnBlur: true, className: 'time-field row-duration', testid: `row-duration-${index}`,
      onCommit: (value) => {
        const minutes = parseMinutes(value);
        if (minutes === null) { showHint('Bitte ganze Minuten eingeben'); durationField.value = String(block.durationMinutes ?? ''); return; }
        update(edit.updateBlock(draft, index, { durationMinutes: minutes }));
      },
    });
    durationField.value = String(block.durationMinutes ?? '');
    // Vor einer festen Uhrzeit ergibt sich die Dauer eines Uhrzeitblocks: Anzeige statt Eingabefeld (3.2).
    const derived = endsAtFixedStart(draft, index)
      ? el('span', {
        class: 'row-derived', attrs: { title: 'Endet mit der festen Uhrzeit des folgenden Blocks' }, dataset: { testid: `row-derived-${index}` },
      })
      : null;
    const durationCell = derived ?? el('label', { class: 'row-field' }, [durationField, el('span', { text: 'min' })]);

    // Typabhängige Felder: Reihenzeit (Spielblock), Endsignal (Spiel- und Pausenblock).
    const typeSpecific = [];
    const fields = edit.editorFieldsOf(block);
    if (fields.interval) {
      typeSpecific.push(selectField({
        options: intervalOptions(block.intervalSeconds), value: intervalValue(block.intervalSeconds),
        label: 'Reihenzeit', testid: `row-interval-${index}`,
        onChange: (value) => update(edit.updateBlock(draft, index, { intervalSeconds: parseIntervalValue(value) })),
      }));
    }
    if (fields.endSignal) {
      typeSpecific.push(checkboxField({
        checked: blockEndSignal(block), label: 'Endsignal', testid: `row-endsignal-${index}`,
        onChange: (checked) => update(edit.updateBlock(draft, index, { endSignal: checked })),
      }));
    }
    if (typeSpecific.length === 0) typeSpecific.push(el('span', { class: 'row-extra' }));

    const startSelect = selectField({
      options: START_OPTIONS, value: block.fixedStart ? 'fixed' : 'after', label: 'Beginn', testid: `row-start-${index}`,
      onChange: (value) => {
        if (value === 'after') {
          structural(edit.startAfterPrevious(draft, index, { keepPrevious: isLockedBlock(draft.blocks[index - 1]) }));
          return;
        }
        // Vorschlag: der bisher geplante Beginn – so bleibt der Zeitplan zunächst gleich.
        const schedule = computeScheduleIfPossible(draft);
        const fixedStart = schedule ? formatTimeOfDay(schedule.blocks[index].startMs) : '12:00';
        structural(edit.updateBlock(draft, index, { fixedStart }));
      },
    });
    const fixedField = timeField({
      label: 'Feste Uhrzeit', placeholder: 'HH:MM', commitOnBlur: true, className: 'time-field row-fixed', testid: `row-fixed-${index}`,
      onCommit: (value) => {
        const time = parseTimeInput(value);
        if (!time) { showHint('Ungültige Uhrzeit – bitte HHMM eingeben, z. B. 1730'); fixedField.value = block.fixedStart ?? ''; return; }
        fixedField.value = time;
        update(edit.updateBlock(draft, index, { fixedStart: time }));
      },
    });
    fixedField.value = block.fixedStart ?? '';
    setHidden(fixedField, !block.fixedStart);
    if (index === 0) setDisabled(startSelect, true);

    const last = draft.blocks.length - 1;
    const up = button('↑', () => structural(edit.moveBlock(draft, index, index - 1)), { class: 'row-button', title: 'Nach oben' });
    const down = button('↓', () => structural(edit.moveBlock(draft, index, index + 1)), { class: 'row-button', title: 'Nach unten' });
    const duplicate = button('Duplizieren', () => structural(edit.duplicateBlock(draft, index)), { class: 'row-button' });
    const remove = button('Löschen', () => structural(edit.removeBlock(draft, index)), { class: 'row-button danger', testid: `row-remove-${index}` });

    setDisabled(up, index === 0 || (isCorrection() && (lock.locked || index <= context.activeIndex + 1)));
    setDisabled(down, index === last || (isCorrection() && (lock.locked || index <= context.activeIndex)));
    setDisabled(duplicate, isCorrection() && index < context.activeIndex);
    setDisabled(remove, isCorrection() && (lock.locked || lock.fixedPosition));
    for (const node of [nameField, typeSelect, startSelect, fixedField]) if (readOnly) setDisabled(node, true);
    if (lock.locked) setDisabled(durationField, true);
    if (readOnly) {
      for (const node of typeSpecific) {
        const controls = node.matches('input,select') ? [node] : [...node.querySelectorAll('input,select')];
        controls.forEach((control) => setDisabled(control, true));
      }
    }

    const item = el('li', { class: 'editor-row', dataset: { type: block.type, testid: `editor-row-${index}` } }, [
      el('div', { class: 'row-main' }, [
        el('span', { class: 'row-index', text: String(index + 1) }),
        times,
        nameField,
        typeSelect,
        durationCell,
        ...typeSpecific,
        startSelect,
        fixedField,
        el('div', { class: 'row-actions' }, [up, down, duplicate, remove]),
      ]),
      lock.label ? el('div', { class: 'row-lock', text: lock.label }) : null,
      issues,
    ]);
    if (lock.locked) item.classList.add('locked');
    return {
      item, times, derived, issues, blockId: block.id,
    };
  }

  function buildRows() {
    rows = draft.blocks.map(buildRow);
    blockList.replaceChildren(...rows.map((row) => row.item));
    refreshDerived();
  }

  // ------------------------------------------------ Prüfung und Zeiten
  function issueItems(list) {
    return list.map(({ kind, message }) => el('li', { class: `issue ${kind}`, text: message }));
  }

  function currentIssues() {
    const base = validatePlan(draft, { running: isCorrection() });
    if (!isCorrection()) return base;
    const { errors, warnings } = q.checkCorrection(store.getState(), draft);
    return { errors, warnings, hints: base.hints };
  }

  function refreshDerived() {
    const { errors, warnings, hints } = currentIssues();
    const all = [
      ...errors.map((e) => ({ ...e, kind: 'error' })),
      ...warnings.map((e) => ({ ...e, kind: 'warning' })),
      ...hints.map((e) => ({ ...e, kind: 'hint' })),
    ];
    const schedule = computeScheduleIfPossible(draft);
    rows.forEach((row, index) => {
      const entry = schedule?.blocks[index];
      setText(row.times, entry ? `${formatTimeOfDay(entry.startMs)}–${formatTimeOfDay(entry.endMs)}` : '––:––');
      if (row.derived) setText(row.derived, entry ? `bis ${formatTimeOfDay(entry.endMs)} (${scheduledMinutes(entry)} min)` : 'bis zur festen Uhrzeit');
      row.issues.replaceChildren(...issueItems(all.filter((i) => i.blockId === row.blockId)));
    });
    const planLevel = all.filter((i) => i.blockId === null || !rows.some((r) => r.blockId === i.blockId));
    const endLine = schedule ? [{ kind: 'info', message: `Geplantes Turnierende: ${formatTimeOfDay(schedule.endMs)} Uhr` }] : [];
    planIssues.replaceChildren(...issueItems([...planLevel, ...endLine]));
    setText(title, `${isCorrection() ? 'Plankorrektur' : 'Planeditor'} – ${draft.name || 'ohne Namen'}${isDirty() ? ' •' : ''}`);
    root.dataset.hasErrors = String(errors.length > 0);
  }

  /** Einfache Feldänderung: nur abgeleitete Anzeigen aktualisieren. */
  function update(next) {
    draft = next;
    refreshDerived();
  }

  /** Strukturelle Änderung: Blockliste neu aufbauen. */
  function structural(next) {
    draft = next;
    buildRows();
  }

  // ---------------------------------------------------------- Aktionen
  async function save() {
    const result = await planFiles.save(planId, draft);
    if (!result) return;
    const renamed = result.plan.name !== draft.name;
    planId = result.id;
    draft = result.plan;
    savedJson = JSON.stringify(draft);
    if (renamed) buildInfo();
    refreshDerived();
    const { errors } = validatePlan(draft);
    showHint(errors.length > 0 ? 'Gespeichert – der Plan enthält noch Fehler und kann so nicht geladen werden' : 'Gespeichert');
  }

  async function saveAs() {
    const result = await planFiles.saveAs(draft);
    if (!result) return;
    planId = result.id;
    draft = result.plan;
    savedJson = JSON.stringify(draft);
    buildInfo();
    refreshDerived();
    showHint(`Gespeichert als „${result.id}“`);
  }

  async function applyCorrection() {
    if (await actions.applyCorrection(draft)) {
      savedJson = JSON.stringify(draft);
      onClose();
    }
  }

  async function close() {
    if (isDirty()) {
      const ok = await confirmDialog({
        title: 'Änderungen verwerfen?',
        lines: [isCorrection() ? 'Die Korrekturen wurden nicht in das laufende Turnier übernommen.' : 'Die Änderungen wurden nicht gespeichert.'],
        confirmLabel: 'Verwerfen',
        variant: 'danger',
      });
      if (!ok) return;
    }
    onClose();
  }

  return {
    root,

    /**
     * Öffnet den Editor.
     * - { mode: 'file', planId, plan } bzw. ohne planId für einen neuen Plan
     * - { mode: 'correction' } öffnet die Turnierkopie des laufenden Turniers
     */
    open(options) {
      mode = options.mode;
      if (mode === 'correction') {
        planId = q.tournamentPlanId(store.getState());
        draft = q.tournamentPlan(store.getState());
        context = q.correctionContext(store.getState());
      } else {
        planId = options.planId ?? null;
        draft = options.plan ? structuredClone(options.plan) : edit.createNewPlan(localDateString(clock.now().wall));
        context = null;
      }
      savedJson = options.plan || mode === 'correction' ? JSON.stringify(draft) : '';
      setHidden(saveButton, isCorrection());
      setHidden(saveAsButton, isCorrection());
      setHidden(applyButton, !isCorrection());
      setHidden(controlBar.root, !q.hasTournament(store.getState()));
      buildInfo();
      buildRows();
    },

    render(state, now) {
      const running = q.hasTournament(state);
      setHidden(controlBar.root, !running);
      if (running) controlBar.render(state, now);
    },
  };
}
