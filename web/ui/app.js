// Rahmen der Oberfläche: Kopfzeile, Banner, optische Hinweise, Planverwaltung,
// Hauptansicht mit Blockliste und Planeditor. Die Oberfläche enthält keine
// Fachlogik; sie liest den Zustand nur über Abfragefunktionen des Kerns (11.4).

import * as q from '../core/queries.js';
import { createActions } from './actions.js';
import { createBlockListView } from './blockListView.js';
import { button, el, setHidden, setText } from './dom.js';
import { createEditorView } from './editorView.js';
import { formatWallClock } from './format.js';
import { installFixedKeys } from './keyboard.js';
import { createMainView } from './mainView.js';
import { createPlanFiles } from './planFiles.js';
import { createPlanPicker } from './planPicker.js';

const HINT_DURATION_MS = 2500;

/**
 * @param {HTMLElement} root
 * @param {{ platform: object, store: object, clock: { now(): {mono:number, wall:number} } }} deps
 */
export function mountApp(root, { platform, store, clock }) {
  // --- Banner: ungefragte Meldungen, nie modal (10.1)
  const banners = el('div', { class: 'banners', attrs: { role: 'status', 'aria-live': 'polite' }, dataset: { testid: 'banners' } });
  function showBanner(message) {
    const banner = el('div', { class: 'banner' }, [el('span', { text: message })]);
    banner.append(button('×', () => banner.remove(), { class: 'banner-close', title: 'Meldung schließen' }));
    banners.append(banner);
  }

  // --- Optischer Hinweis bei nicht verfügbarer Funktion (10.1)
  const hint = el('div', { class: 'hint', attrs: { role: 'status', 'aria-live': 'assertive' }, dataset: { testid: 'hint' } });
  let hintTimer = null;
  function showHint(message) {
    hint.textContent = message;
    hint.classList.remove('visible');
    void hint.offsetWidth; // Animation neu starten
    hint.classList.add('visible');
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => hint.classList.remove('visible'), HINT_DURATION_MS);
  }

  const actions = createActions({ store, platform, clock, showHint, showBanner });
  const planFiles = createPlanFiles({ platform, store, showBanner });

  // --- Ansichten
  let view = 'main'; // 'main' | 'editor'
  let pickerRequested = false;

  const mainView = createMainView(actions);
  const blockListView = createBlockListView(actions);
  const tournamentView = el('div', { class: 'tournament-view' }, [mainView.root, blockListView.root]);
  const editor = createEditorView({
    store, clock, actions, planFiles, showHint,
    onClose: () => {
      view = 'main';
      picker.refresh();
    },
  });

  async function openEditor(planId) {
    if (planId !== null && planId === q.tournamentPlanId(store.getState())) {
      // Während des Turniers öffnet der Editor die Turnierkopie (8.3).
      editor.open({ mode: 'correction' });
    } else if (planId === null) {
      editor.open({ mode: 'file' });
    } else {
      let plan;
      try {
        plan = await planFiles.read(planId);
      } catch (error) {
        showBanner(`Plan konnte nicht geöffnet werden: ${error.message}`);
        return;
      }
      editor.open({ mode: 'file', planId, plan });
    }
    view = 'editor';
  }

  const picker = createPlanPicker({ planFiles, actions, onEdit: openEditor, showBanner });

  // --- Kopfzeile
  const tournamentLabel = el('span', { class: 'tournament-name', dataset: { testid: 'tournament-name' } });
  const wallClock = el('span', { class: 'wall-clock', dataset: { testid: 'wall-clock' } });
  const versionInfo = el('span', { class: 'app-info' });
  const correctButton = button('Plan korrigieren', () => openEditor(q.tournamentPlanId(store.getState())), { class: 'header-button', testid: 'correct-plan' });
  const plansButton = button('Pläne', () => togglePicker(), { class: 'header-button', testid: 'show-plans' });
  const resetButton = button('Turnier zurücksetzen', () => actions.resetTournament(), { class: 'header-button danger', testid: 'reset-tournament' });
  const endButton = button('Turnier beenden', () => actions.endTournament(), { class: 'header-button danger', testid: 'end-tournament' });
  const header = el('header', { class: 'app-header' }, [
    el('h1', { class: 'app-title', text: 'Turniermanager' }),
    tournamentLabel,
    el('span', { class: 'spacer' }),
    wallClock,
    correctButton,
    plansButton,
    resetButton,
    endButton,
    versionInfo,
  ]);

  function togglePicker() {
    pickerRequested = !pickerRequested;
    if (pickerRequested) picker.refresh();
  }

  root.replaceChildren(header, banners, hint, picker.root, tournamentView, editor.root);

  installFixedKeys({
    space: () => actions.space(),
    sync: () => actions.sync(),
    adjust: (seconds) => actions.adjust(seconds),
  });

  platform.system.getInfo().then(
    ({ appVersion, platform: name }) => setText(versionInfo, `v${appVersion} · ${name}`),
    () => {},
  );

  let wasLoaded = null;
  function render() {
    const state = store.getState();
    const now = clock.now();
    const loaded = q.hasTournament(state);

    if (loaded !== wasLoaded) {
      // Nach Laden oder Beenden die Planauswahl passend ein- bzw. ausblenden.
      pickerRequested = false;
      if (!loaded) picker.refresh();
      wasLoaded = loaded;
    }

    const inEditor = view === 'editor';
    setText(wallClock, formatWallClock(now.wall));
    setText(tournamentLabel, q.tournamentName(state) ?? '');
    for (const node of [correctButton, plansButton, resetButton, endButton]) setHidden(node, !loaded || inEditor);
    setText(plansButton, pickerRequested ? 'Pläne ausblenden' : 'Pläne');
    setHidden(picker.root, inEditor || (loaded && !pickerRequested));
    setHidden(tournamentView, inEditor || !loaded);
    setHidden(editor.root, !inEditor);
    root.dataset.view = view;

    if (inEditor) {
      editor.render(state, now);
    } else if (loaded) {
      mainView.render(state, now);
      blockListView.render(state, now.wall);
    }
    window.requestAnimationFrame(render);
  }

  return {
    showBanner,
    /** Startet die Darstellung (nach dem Bereitstellen der Pläne). */
    async start() {
      await picker.refresh();
      window.requestAnimationFrame(render);
      document.body.dataset.ready = 'true';
    },
  };
}
