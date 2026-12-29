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

/**
 * Schaltfläche mit gezeichnetem Symbol (`data-icon`, Formen in styles.css) statt
 * Schriftzeichen: Android stellt ▶ ⏸ ⏹ sonst als farbige Emojis dar. Der `title`
 * ist zugleich der Name für Bedienhilfen und deshalb Pflicht.
 * @param {'play'|'pause'|'stop'|'previous'|'next'} icon
 */
export function iconButton(icon, onClick, options) {
  const node = button('', onClick, options);
  setIcon(node, icon);
  return node;
}

export function setIcon(node, icon) {
  if (node.dataset.icon !== icon) node.dataset.icon = icon;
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
export function timeField({
  placeholder = 'MM:SS', label, onCommit, testid, allowed = /^[\d:]+$/, commitOnBlur = false, className = 'time-field',
}) {
  const input = el('input', {
    class: className,
    attrs: { type: 'text', inputmode: 'numeric', autocomplete: 'off', spellcheck: 'false', placeholder, 'aria-label': label },
    dataset: { timefield: 'true' },
  });
  if (testid) input.dataset.testid = testid;
  input.addEventListener('beforeinput', (event) => {
    if (event.data && !allowed.test(event.data)) event.preventDefault();
  });
  let committedByEnter = false;
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      committedByEnter = true;
      onCommit(input.value);
      input.blur();
      committedByEnter = false;
    } else if (event.key === 'Escape' && !commitOnBlur) {
      input.value = '';
      input.blur();
    }
  });
  if (commitOnBlur) {
    input.addEventListener('change', () => { if (!committedByEnter) onCommit(input.value); });
  }
  return input;
}

/** Freitextfeld (z. B. Namen im Editor): hier wirken die festen Tasten nicht (10.1). */
export function textField({ value = '', label, onCommit, testid, className = 'text-field' }) {
  const input = el('input', {
    class: className,
    attrs: { type: 'text', autocomplete: 'off', 'aria-label': label },
  });
  input.value = value;
  if (testid) input.dataset.testid = testid;
  input.addEventListener('change', () => onCommit(input.value));
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      input.blur();
    }
  });
  return input;
}

/** Auswahlliste; gibt den Fokus nach der Auswahl ab. */
export function selectField({ options, value, label, onChange, testid, className = 'select-field' }) {
  const select = el('select', { class: className, attrs: { 'aria-label': label } },
    options.map((option) => el('option', { text: option.label, attrs: { value: option.value } })));
  select.value = value;
  if (testid) select.dataset.testid = testid;
  select.addEventListener('change', () => {
    onChange(select.value);
    select.blur();
  });
  return select;
}

/** Kontrollkästchen mit Beschriftung. */
export function checkboxField({ checked, label, onChange, testid }) {
  const input = el('input', { attrs: { type: 'checkbox' } });
  input.checked = checked;
  if (testid) input.dataset.testid = testid;
  input.addEventListener('change', () => {
    onChange(input.checked);
    input.blur();
  });
  return el('label', { class: 'check' }, [input, el('span', { text: label })]);
}
