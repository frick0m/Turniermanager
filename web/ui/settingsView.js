// Geräteeinstellungen der Signale (Spezifikation 5.8, 10): Lautstärke, Ton je
// Signal (eingebaut oder eigene Datei), Testton. Einstellungen gelten für das
// Gerät und überdauern ein Turnier.

import { BUILTIN_SOUNDS } from '../audio/sounds.js';
import { SIGNAL_KINDS, SIGNAL_LABELS, sameSoundForBoth } from '../runtime/signalSettings.js';
import * as q from '../core/queries.js';
import { button, el, setHidden, setText } from './dom.js';
import { createControlBar } from './controlBar.js';

const FILE_VALUE = 'file';

/**
 * @param {object} deps
 * @param {ReturnType<import('../audio/signalController.js').createSignalController>} deps.signals
 * @param {(message: string) => void} deps.showHint
 * @param {ReturnType<import('./actions.js').createActions>} deps.actions
 * @param {() => void} deps.onClose
 */
export function createSettingsView({ signals, actions, showHint, onClose }) {
  // Feste Steuerleiste: Hauptzeit, Start/Pause/Weiter und Sync bleiben auch hier bedienbar.
  const controlBar = createControlBar(actions);
  const volumeInput = el('input', {
    class: 'volume-slider',
    attrs: { type: 'range', min: '0', max: '100', step: '5', 'aria-label': 'Lautstärke der Signale' },
    dataset: { testid: 'signal-volume' },
  });
  const volumeValue = el('span', { class: 'volume-value' });
  volumeInput.addEventListener('input', () => setText(volumeValue, `${volumeInput.value} %`));
  volumeInput.addEventListener('change', async () => {
    await signals.update({ volume: Number(volumeInput.value) / 100 });
    volumeInput.blur();
  });

  const warning = el('p', { class: 'settings-warning', text: 'Reihenwechsel und Endsignal haben denselben Ton – sie sollten unterscheidbar sein.' });
  const rows = {};

  function soundRow(kind) {
    const select = el('select', { class: 'select-field', attrs: { 'aria-label': `Ton für ${SIGNAL_LABELS[kind]}` }, dataset: { testid: `sound-${kind}` } });
    select.addEventListener('change', async () => {
      select.blur();
      if (select.value === FILE_VALUE) return;
      await signals.update({ [kind]: { type: 'builtin', id: select.value } });
      render();
    });
    const chooseFile = button('Eigene Datei wählen …', async () => {
      try {
        if (await signals.chooseFile(kind)) render();
      } catch (error) {
        showHint(`Datei konnte nicht übernommen werden: ${error.message}`);
      }
    }, { class: 'small-button', testid: `choose-${kind}` });
    const test = button('Testton', () => {
      if (!signals.test(kind)) showHint('Ton ist blockiert – bitte einmal auf die Oberfläche tippen');
    }, { class: 'small-button', testid: `test-${kind}` });
    rows[kind] = { select };
    return el('div', { class: 'setting-row' }, [
      el('span', { class: 'field-label', text: SIGNAL_LABELS[kind] }), select, chooseFile, test,
    ]);
  }

  const root = el('section', { class: 'settings-view', dataset: { testid: 'settings-view' } }, [
    el('div', { class: 'editor-head' }, [
      el('h2', { class: 'editor-title', text: 'Einstellungen' }),
      el('span', { class: 'spacer' }),
      button('Zurück', () => onClose(), { class: 'editor-button', testid: 'settings-back' }),
    ]),
    el('section', { class: 'panel settings-panel' }, [
      el('h3', { class: 'panel-title', text: 'Signale' }),
      el('div', { class: 'setting-row' }, [el('span', { class: 'field-label', text: 'Lautstärke' }), volumeInput, volumeValue]),
      ...SIGNAL_KINDS.map(soundRow),
      warning,
      el('p', { class: 'field-help', text: 'Eigene Tondateien werden in das App-Datenverzeichnis kopiert. Die Lautstärke der Signale ist unabhängig von der Musik.' }),
    ]),
  ]);

  function render() {
    const settings = signals.settings;
    volumeInput.value = String(Math.round(settings.volume * 100));
    setText(volumeValue, `${volumeInput.value} %`);
    for (const kind of SIGNAL_KINDS) {
      const choice = settings[kind];
      const options = BUILTIN_SOUNDS.map((sound) => el('option', { text: sound.label, attrs: { value: sound.id } }));
      if (choice.type === 'file') options.push(el('option', { text: `Eigene Datei: ${choice.name}`, attrs: { value: FILE_VALUE } }));
      rows[kind].select.replaceChildren(...options);
      rows[kind].select.value = choice.type === 'file' ? FILE_VALUE : choice.id;
    }
    setHidden(warning, !sameSoundForBoth(settings));
  }

  root.append(controlBar.root);

  return {
    root,
    open: render,
    /** Steuerleiste nur bei laufendem Turnier. */
    render(state, now) {
      const running = q.hasTournament(state);
      setHidden(controlBar.root, !running);
      if (running) controlBar.render(state, now);
    },
  };
}
