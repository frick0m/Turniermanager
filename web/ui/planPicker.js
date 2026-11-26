// Planverwaltung in der Hauptansicht (Spezifikation 4.2, 8.1, 8.2):
// Pläne laden, bearbeiten, neu anlegen, importieren, exportieren und löschen.

import { validatePlan } from '../core/plan.js';
import { parsePlannedStart } from '../core/schedule.js';
import { button, el } from './dom.js';
import { formatTimeOfDay } from './format.js';

function describeStart(plan) {
  const start = parsePlannedStart(plan?.plannedStart);
  if (!start) return '';
  const date = new Date(start.year, start.month - 1, start.day, start.hour, start.minute);
  return `${date.toLocaleDateString('de-DE')} · ${formatTimeOfDay(date.getTime())} Uhr · ${plan.blocks.length} Blöcke`;
}

/**
 * @param {object} deps
 * @param {ReturnType<import('./planFiles.js').createPlanFiles>} deps.planFiles
 * @param {ReturnType<import('./actions.js').createActions>} deps.actions
 * @param {(planId: string|null) => void} deps.onEdit Plan im Editor öffnen (null = neuer Plan)
 * @param {(message:string) => void} deps.showBanner
 */
export function createPlanPicker({ planFiles, actions, onEdit, showBanner }) {
  const list = el('ul', { class: 'plan-list', dataset: { testid: 'plan-list' } });
  const root = el('section', { class: 'plan-picker panel', dataset: { testid: 'plan-picker' } }, [
    el('div', { class: 'picker-head' }, [
      el('h2', { class: 'panel-title', text: 'Turnierpläne' }),
      el('span', { class: 'spacer' }),
      button('Neuer Plan', () => onEdit(null), { class: 'header-button', testid: 'new-plan' }),
      button('Importieren', async () => { if (await planFiles.importPlan()) await refresh(); }, { class: 'header-button', testid: 'import-plan' }),
    ]),
    list,
  ]);

  async function refresh() {
    let entries;
    try {
      entries = await planFiles.list();
    } catch (error) {
      showBanner(`Pläne konnten nicht gelesen werden: ${error.message}`);
      return;
    }
    const rows = await Promise.all(entries.map(async (entry) => {
      let plan = null;
      try {
        plan = await planFiles.read(entry.id);
      } catch {
        // Unlesbare Pläne werden als fehlerhaft gezeigt.
      }
      const errors = plan ? validatePlan(plan).errors : [{ message: 'Datei nicht lesbar' }];
      const item = el('li', { class: 'plan-entry', dataset: { testid: `plan-${entry.id}` } }, [
        el('div', { class: 'plan-text' }, [
          el('span', { class: 'plan-name', text: entry.name }),
          el('span', { class: 'plan-meta', text: errors.length > 0 ? `fehlerhaft: ${errors[0].message}` : describeStart(plan) }),
        ]),
        el('div', { class: 'plan-actions' }, [
          plan ? button('Bearbeiten', () => onEdit(entry.id), { class: 'small-button', testid: `edit-${entry.id}` }) : null,
          button('Exportieren', () => planFiles.exportPlan(entry.id), { class: 'small-button', testid: `export-${entry.id}` }),
          button('Löschen', async () => { if (await planFiles.remove(entry.id, entry.name)) await refresh(); }, {
            class: 'small-button danger', testid: `delete-${entry.id}`,
          }),
          button('Laden', () => actions.loadPlan(entry.id), { class: 'load-button', testid: `load-${entry.id}` }),
        ]),
      ]);
      if (errors.length > 0) item.classList.add('invalid');
      return item;
    }));
    list.replaceChildren(...(rows.length > 0 ? rows : [el('li', { class: 'plan-empty', text: 'Noch keine Pläne – „Neuer Plan“ oder „Importieren“.' })]));
  }

  return { root, refresh };
}
