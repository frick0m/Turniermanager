// Dialoge für Rückfragen (10.1):
// - Fokus liegt immer auf der sicheren Option (Abbrechen bzw. „nichts ändern“).
// - Enter löst die fokussierte Schaltfläche aus, Escape bedeutet Abbrechen.
// - Solange ein Dialog offen ist, wirken die festen Tasten nicht.
// Ungefragte Meldungen sind nie Dialoge, sondern Banner (app.js).

import { el } from './dom.js';

let openCount = 0;

export function isDialogOpen() {
  return openCount > 0;
}

/**
 * Öffnet einen Dialog und liefert den Wert der gewählten Schaltfläche.
 * @param {object} options
 * @param {string} options.title
 * @param {string[]} [options.lines] Textzeilen
 * @param {Array<{ label: string, value: string, variant?: 'primary'|'danger' }>} options.actions
 * @param {string} [options.cancelLabel]
 * @returns {Promise<string|null>} Wert der Schaltfläche oder null bei Abbrechen
 */
export function openDialog({ title, lines = [], actions, cancelLabel = 'Abbrechen' }) {
  return new Promise((resolve) => {
    const dialog = el('dialog', { class: 'dialog', attrs: { 'aria-labelledby': 'dialog-title' } });
    const cancel = el('button', { class: 'dialog-button safe', text: cancelLabel, attrs: { type: 'button' }, dataset: { testid: 'dialog-cancel' } });
    const buttons = actions.map((action) => el('button', {
      class: `dialog-button ${action.variant ?? 'primary'}`,
      text: action.label,
      attrs: { type: 'button' },
      dataset: { value: action.value, testid: `dialog-${action.value}` },
    }));

    dialog.append(
      el('h2', { class: 'dialog-title', text: title, attrs: { id: 'dialog-title' } }),
      ...lines.map((line) => el('p', { class: 'dialog-line', text: line })),
      el('div', { class: 'dialog-actions' }, [...buttons, cancel]),
    );

    let settled = false;
    function close(value) {
      if (settled) return;
      settled = true;
      openCount -= 1;
      dialog.close();
      dialog.remove();
      resolve(value);
    }

    cancel.addEventListener('click', () => close(null));
    buttons.forEach((node) => node.addEventListener('click', () => close(node.dataset.value)));
    dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      close(null);
    });

    openCount += 1;
    document.body.append(dialog);
    dialog.showModal();
    cancel.focus();
  });
}

/** Ja/Abbrechen-Rückfrage. @returns {Promise<boolean>} */
export async function confirmDialog({ title, lines, confirmLabel, variant = 'primary' }) {
  const result = await openDialog({ title, lines, actions: [{ label: confirmLabel, value: 'confirm', variant }] });
  return result === 'confirm';
}
