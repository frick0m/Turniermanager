// Einsatz-Checkliste (Spezifikation 10.3) als einklappbares Bedienfeld, nie
// modal. Eingeklappt bleibt ein Knopf mit dem Fortschritt; so ist die Liste
// jederzeit erreichbar, ohne die Kopfzeile zu verlängern.

import { button, checkboxField, el, setText } from './dom.js';

/**
 * @param {object} deps
 * @param {ReturnType<import('../runtime/checklist.js').createChecklist>} deps.checklist
 */
export function createChecklistPanel({ checklist }) {
  const toggle = button('', () => checklist.setOpen(!checklist.view().open), { class: 'checklist-toggle', testid: 'checklist-toggle' });
  const list = el('div', { class: 'checklist-items', dataset: { testid: 'checklist-items' } });
  const footer = el('div', { class: 'checklist-footer' });
  const body = el('div', { class: 'checklist-body' }, [list, footer]);
  const root = el('section', { class: 'panel checklist-panel', dataset: { testid: 'checklist-panel' } }, [toggle, body]);

  let renderedVersion = -1;

  function renderView(view) {
    root.classList.toggle('open', view.open);
    root.classList.toggle('complete', view.done === view.total);
    body.hidden = !view.open;
    setText(toggle, `Einsatz-Checkliste · ${view.done}/${view.total}${view.open ? ' – einklappen' : ''}`);
    if (!view.open) return;
    list.replaceChildren(...view.items.map((item) => checkboxField({
      checked: item.checked,
      label: item.text,
      testid: `checklist-${item.id}`,
      onChange: (checked) => checklist.setChecked(item.id, checked),
    })));
    footer.replaceChildren(checkboxField({
      checked: view.autoShow,
      label: 'Beim Laden eines Plans automatisch anzeigen',
      testid: 'checklist-autoshow',
      onChange: (on) => checklist.setAutoShow(on),
    }));
  }

  return {
    root,
    render() {
      const view = checklist.view();
      if (view.version === renderedVersion) return;
      renderedVersion = view.version;
      renderView(view);
    },
  };
}
