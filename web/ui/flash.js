// Optisches Doppel der Signale (Spezifikation 5.8): deutliches Aufblinken,
// für Reihenwechsel und Endsignal unterschiedlich. So fällt ein Ausfall der
// Tonausgabe sofort auf. Blockiert keine Bedienung (pointer-events: none).

import { el } from './dom.js';

export function createFlash() {
  const root = el('div', { class: 'signal-flash', attrs: { 'aria-hidden': 'true' }, dataset: { testid: 'signal-flash', count: '0' } });
  const label = el('span', { class: 'signal-flash-label' });
  root.append(label);

  const LABELS = { lineChange: 'WECHSEL', end: 'ENDE' };

  return {
    root,
    show(kind) {
      root.dataset.kind = kind;
      root.dataset.count = String(Number(root.dataset.count) + 1);
      label.textContent = LABELS[kind] ?? '';
      root.classList.remove('active');
      void root.offsetWidth; // Animation neu starten
      root.classList.add('active');
    },
  };
}
