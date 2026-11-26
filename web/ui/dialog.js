// Dialoge für Rückfragen (10.1):
// - Fokus liegt auf der sicheren Option (Abbrechen bzw. „nichts ändern“),
//   sofern nicht ausdrücklich eine andere harmlose Vorgabe gesetzt ist.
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
 * @param {string} [options.focusValue] Schaltfläche mit Fokus (Standard: Abbrechen)
 * @param {HTMLElement} [options.content] zusätzlicher Inhalt (z. B. Eingabefeld)
 * @returns {Promise<string|null>} Wert der Schaltfläche oder null bei Abbrechen
 */
export function openDialog({ title, lines = [], actions, cancelLabel = 'Abbrechen', focusValue = null, content = null }) {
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
      ...(content ? [content] : []),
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
    const focusTarget = buttons.find((node) => node.dataset.value === focusValue) ?? cancel;
    focusTarget.focus();
  });
}

/** Ja/Abbrechen-Rückfrage. @returns {Promise<boolean>} */
export async function confirmDialog({ title, lines, confirmLabel, variant = 'primary' }) {
  const result = await openDialog({ title, lines, actions: [{ label: confirmLabel, value: 'confirm', variant }] });
  return result === 'confirm';
}

/** Meldung mit nur einer Schaltfläche „Schließen“. */
export async function messageDialog({ title, lines }) {
  await openDialog({ title, lines, actions: [], cancelLabel: 'Schließen' });
}

/**
 * Texteingabe (Freitext, z. B. neuer Planname). Enter bestätigt.
 * @returns {Promise<string|null>} eingegebener Text oder null bei Abbrechen
 */
export async function promptDialog({ title, lines, label, value = '', confirmLabel }) {
  const input = el('input', { class: 'text-field dialog-input', attrs: { type: 'text', 'aria-label': label }, dataset: { testid: 'dialog-input' } });
  input.value = value;
  const promise = openDialog({
    title, lines, content: input, actions: [{ label: confirmLabel, value: 'confirm' }],
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      input.closest('dialog').querySelector('[data-value="confirm"]').click();
    }
  });
  setTimeout(() => { input.focus(); input.select(); }, 0);
  const result = await promise;
  return result === 'confirm' ? input.value : null;
}
