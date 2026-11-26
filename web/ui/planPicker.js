// Auswahl eines Plans zum Laden (Spezifikation 4.2, 8.1).
// Der Planeditor mit Import/Export folgt in Phase 2.

import { validatePlan } from '../core/plan.js';
import { button, el } from './dom.js';
import { formatTimeOfDay } from './format.js';
import { parsePlannedStart } from '../core/schedule.js';

function describeStart(plan) {
  const start = parsePlannedStart(plan?.plannedStart);
  if (!start) return '';
  const date = new Date(start.year, start.month - 1, start.day, start.hour, start.minute);
  return `${date.toLocaleDateString('de-DE')} · ${formatTimeOfDay(date.getTime())}`;
}

/**
 * @param {object} platform
 * @param {ReturnType<import('./actions.js').createActions>} actions
 * @param {(message:string) => void} showBanner
 */
export function createPlanPicker(platform, actions, showBanner) {
  const list = el('ul', { class: 'plan-list', dataset: { testid: 'plan-list' } });
  const root = el('section', { class: 'plan-picker panel', dataset: { testid: 'plan-picker' } }, [
    el('h2', { class: 'panel-title', text: 'Turnierplan laden' }),
    list,
  ]);

  async function refresh() {
    let entries;
    try {
      entries = await platform.plans.list();
    } catch (error) {
      showBanner(`Pläne konnten nicht gelesen werden: ${error.message}`);
      return;
    }
    const rows = await Promise.all(entries.map(async (entry) => {
      let plan = null;
      try {
        plan = await platform.plans.read(entry.id);
      } catch {
        // Unlesbare Pläne werden als fehlerhaft gezeigt.
      }
      const errors = plan ? validatePlan(plan).errors : [{ message: 'nicht lesbar' }];
      const item = el('li', { class: 'plan-entry' }, [
        el('div', { class: 'plan-text' }, [
          el('span', { class: 'plan-name', text: entry.name }),
          el('span', { class: 'plan-meta', text: errors.length > 0 ? `fehlerhaft: ${errors[0].message}` : describeStart(plan) }),
        ]),
        button('Laden', () => actions.loadPlan(entry.id), { class: 'load-button', testid: `load-${entry.id}` }),
      ]);
      if (errors.length > 0) item.classList.add('invalid');
      return item;
    }));
    list.replaceChildren(...(rows.length > 0 ? rows : [el('li', { class: 'plan-empty', text: 'Keine Pläne vorhanden.' })]));
  }

  return { root, refresh };
}
