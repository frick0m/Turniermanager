// Kleine DOM-Hilfen für die Oberfläche (ohne Framework).

/**
 * Erzeugt ein Element.
 * @param {string} tag
 * @param {{ class?: string, text?: string, attrs?: Record<string,string>, on?: Record<string, Function>, dataset?: Record<string,string> }} [options]
 * @param {Array<Node|string|null|undefined>} [children]
 */
export function el(tag, options = {}, children = []) {
  const node = document.createElement(tag);
  if (options.class) node.className = options.class;
  if (options.text !== undefined) node.textContent = options.text;
  for (const [name, value] of Object.entries(options.attrs ?? {})) node.setAttribute(name, value);
  for (const [name, value] of Object.entries(options.dataset ?? {})) node.dataset[name] = value;
  for (const [type, handler] of Object.entries(options.on ?? {})) node.addEventListener(type, handler);
  for (const child of children) {
    if (child !== null && child !== undefined) node.append(child);
  }
  return node;
}

/** Schaltfläche, die nach einem Klick keinen Tastaturfokus behält (10.1). */
export function button(label, onClick, { class: className = '', testid, title } = {}) {
  const node = el('button', { class: className, text: label, attrs: { type: 'button' } });
  if (testid) node.dataset.testid = testid;
  if (title) node.title = title;
  node.addEventListener('click', (event) => {
    node.blur();
    onClick(event);
  });
  return node;
}

export function setText(node, text) {
  if (node.textContent !== text) node.textContent = text;
}

export function setHidden(node, hidden) {
  if (node.hidden !== hidden) node.hidden = hidden;
}

export function setDisabled(node, disabled) {
  if (node.disabled !== disabled) node.disabled = disabled;
}

/** Setzt den Wert eines Eingabefelds nur, wenn es gerade nicht bearbeitet wird. */
export function setFieldValue(input, value) {
  if (document.activeElement !== input && input.value !== value) input.value = value;
}

/**
 * Zeitfeld (10.1): Textfeld mit Zifferneingabe, keine Zahlenfeld-Eigenheiten.
 * Leertaste, `S` und Pfeiltasten werden nicht aufgenommen – sie behalten ihre
 * feste Funktion (keyboard.js). Enter bestätigt und gibt den Fokus ab.
 */
export function timeField({ placeholder = 'MM:SS', label, onCommit, testid }) {
  const input = el('input', {
    class: 'time-field',
    attrs: { type: 'text', inputmode: 'numeric', autocomplete: 'off', spellcheck: 'false', placeholder, 'aria-label': label },
    dataset: { timefield: 'true' },
  });
  if (testid) input.dataset.testid = testid;
  input.addEventListener('beforeinput', (event) => {
    if (event.data && !/^[\d:]+$/.test(event.data)) event.preventDefault();
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      onCommit(input.value);
      input.blur();
    } else if (event.key === 'Escape') {
      input.value = '';
      input.blur();
    }
  });
  return input;
}
