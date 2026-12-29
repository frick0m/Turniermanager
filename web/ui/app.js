// Rahmen der Oberfläche: Kopfzeile, Banner, optische Hinweise, Planverwaltung,
// Hauptansicht mit Blockliste und Planeditor. Die Oberfläche enthält keine
// Fachlogik; sie liest den Zustand nur über Abfragefunktionen des Kerns (11.4).

import * as q from '../core/queries.js';
import { createActions } from './actions.js';
import { createBlockListView } from './blockListView.js';
import { createChecklistPanel } from './checklistPanel.js';
import { button, el, setHidden, setText } from './dom.js';
import { createEditorView } from './editorView.js';
import { createFlash } from './flash.js';
import { formatWallClock } from './format.js';
import { installFixedKeys } from './keyboard.js';
import { createMainView } from './mainView.js';
import { createMusicPanel } from './musicPanel.js';
import { createMusicView } from './musicView.js';
import { createPlanFiles } from './planFiles.js';
import { createPlanPicker } from './planPicker.js';
import { createSettingsView } from './settingsView.js';

const HINT_DURATION_MS = 2500;

/**
 * @param {HTMLElement} root
 * @param {object} deps
 * @param {object} deps.platform
 * @param {object} deps.store
 * @param {{ now(): {mono:number, wall:number} }} deps.clock
 * @param {ReturnType<import('../audio/signalController.js').createSignalController>} deps.signals
 * @param {ReturnType<import('../runtime/musicController.js').createMusicController>} deps.music
 * @param {ReturnType<import('../runtime/logo.js').createLogo>} deps.logo
 * @param {ReturnType<import('../runtime/checklist.js').createChecklist>} deps.checklist
 */
export function mountApp(root, {
  platform, store, clock, signals, music, logo, checklist,
}) {
  // --- Banner: ungefragte Meldungen, nie modal (10.1)
  const banners = el('div', { class: 'banners', attrs: { role: 'status', 'aria-live': 'polite' }, dataset: { testid: 'banners' } });
  /** Ungefragte Meldung; mit `id` ersetzt sie eine bestehende gleicher Kennung statt sich zu stapeln. */
  function showBanner(message, id = null) {
    if (id) banners.querySelector(`[data-banner-id="${id}"]`)?.remove();
    const banner = el('div', { class: 'banner' }, [el('span', { text: message })]);
    if (id) banner.dataset.bannerId = id;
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
  let view = 'main'; // 'main' | 'editor' | 'settings' | 'music'
  const flash = createFlash();
  const closeView = () => { view = 'main'; };
  const settingsView = createSettingsView({
    signals, music, logo, actions, showHint, onClose: closeView,
    openLogFolder: () => platform.system.openLogFolder(),
    exportLog: () => platform.system.exportLog(),
  });
  let pickerRequested = false;

  // Einsatz-Checkliste (10.3) und Musiksteuerung (7.3) sind je ein Bedienfeld,
  // das je nach Ansicht umgehängt wird: rechte Spalte im Turnier, unter der
  // Planauswahl ohne Turnier; die Musiksteuerung auch in der Ansicht „Musik“.
  const checklistPanel = createChecklistPanel({ checklist });
  const musicPanel = createMusicPanel({ music, showHint, onOpenMusicView: () => { view = 'music'; } });
  const musicView = createMusicView({ music, actions, showHint, showBanner, onClose: closeView });
  const slot = () => el('div', { class: 'panel-slot' });
  const side = { checklist: slot(), music: slot() };
  const idle = { checklist: slot(), music: slot() };
  const idleArea = el('div', { class: 'idle-area' }, [idle.checklist, idle.music]);

  const mainView = createMainView(actions);
  const blockListView = createBlockListView(actions);
  const sideColumn = el('div', { class: 'side-column' }, [side.checklist, side.music, blockListView.root]);
  const tournamentView = el('div', { class: 'tournament-view' }, [mainView.root, sideColumn]);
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

  // --- Kopfzeile: eigenes Logo (10.2), Titel, Turniername
  const logoImage = el('img', { class: 'app-logo', attrs: { alt: 'Logo' }, dataset: { testid: 'app-logo' } });
  logoImage.hidden = true;
  logoImage.addEventListener('error', () => logo.reportBroken());
  let renderedLogoVersion = -1;
  function renderLogo() {
    if (logo.version === renderedLogoVersion) return;
    renderedLogoVersion = logo.version;
    if (logo.url) logoImage.src = logo.url;
    else logoImage.removeAttribute('src');
    setHidden(logoImage, !logo.url);
  }

  const tournamentLabel = el('span', { class: 'tournament-name', dataset: { testid: 'tournament-name' } });
  const wallClock = el('span', { class: 'wall-clock', dataset: { testid: 'wall-clock' } });
  const correctButton = button('Plan korrigieren', () => openEditor(q.tournamentPlanId(store.getState())), { class: 'header-button', testid: 'correct-plan' });
  const plansButton = button('Pläne', () => togglePicker(), { class: 'header-button', testid: 'show-plans' });
  const resetButton = button('Turnier zurücksetzen', () => actions.resetTournament(), { class: 'header-button danger', testid: 'reset-tournament' });
  const endButton = button('Turnier beenden', () => actions.endTournament(), { class: 'header-button danger', testid: 'end-tournament' });
  const settingsButton = button('Einstellungen', () => { settingsView.open(); view = 'settings'; }, { class: 'header-button', testid: 'open-settings' });
  const header = el('header', { class: 'app-header' }, [
    logoImage,
    el('h1', { class: 'app-title', text: 'Turniermanager' }),
    tournamentLabel,
    wallClock,
    correctButton,
    plansButton,
    resetButton,
    endButton,
    settingsButton,
  ]);

  function togglePicker() {
    pickerRequested = !pickerRequested;
    if (pickerRequested) picker.refresh();
  }

  root.replaceChildren(header, banners, hint, picker.root, idleArea, tournamentView, editor.root, settingsView.root, musicView.root, flash.root);

  /** Hängt ein Bedienfeld in den Platz der aktuellen Ansicht; null = nicht sichtbar. */
  function place(panel, target) {
    if (!target) {
      panel.root.remove();
      return;
    }
    if (panel.root.parentNode !== target) target.append(panel.root);
    panel.render();
  }

  /** Plätze von Checkliste und Musiksteuerung je Ansicht. */
  function panelSlots(loaded) {
    if (view === 'music') return { checklist: null, music: musicView.musicSlot };
    if (view !== 'main') return { checklist: null, music: null };
    return loaded ? side : idle;
  }

  installFixedKeys({
    space: () => actions.space(),
    sync: (direction) => actions.sync(direction),
    adjust: (seconds) => actions.adjust(seconds),
  });

  // Version und Plattform stehen unter „Über“ in den Einstellungen (11.3).
  platform.system.getInfo().then((info) => settingsView.setInfo(info), () => {});

  let wasLoaded = null;
  let lastRenderError = null;

  /**
   * Render-Schleife: meldet sich zuerst für das nächste Bild an, damit ein
   * Fehler die Anzeige nie dauerhaft einfriert. Ein Fehler erscheint einmal als
   * Banner und im technischen Protokoll (11.5 Nr. 5, Nr. 16).
   */
  function render() {
    window.requestAnimationFrame(render);
    try {
      renderFrame();
      lastRenderError = null;
    } catch (error) {
      if (lastRenderError === error.message) return;
      lastRenderError = error.message;
      showBanner(`Anzeigefehler: ${error.message}`, 'render-error');
      platform.system.logError({ source: 'ui:render', message: error.message, stack: error.stack }).catch(() => {});
    }
  }

  function renderFrame() {
    const state = store.getState();
    const now = clock.now();
    const loaded = q.hasTournament(state);

    if (loaded !== wasLoaded) {
      // Nach Laden oder Beenden die Planauswahl passend ein- bzw. ausblenden.
      pickerRequested = false;
      if (!loaded) picker.refresh();
      wasLoaded = loaded;
    }
    // Neues Turnier (Laden, Zurücksetzen): Checkliste anbieten (10.3).
    checklist.tournamentChanged(q.tournamentId(state));

    const inEditor = view === 'editor';
    const inSettings = view === 'settings';
    const inMusic = view === 'music';
    renderLogo();
    setText(wallClock, formatWallClock(now.wall));
    setText(tournamentLabel, q.tournamentName(state) ?? '');
    const elsewhere = inEditor || inSettings || inMusic;
    for (const node of [correctButton, plansButton, resetButton, endButton]) setHidden(node, !loaded || elsewhere);
    setHidden(settingsButton, elsewhere);
    setText(plansButton, pickerRequested ? 'Pläne ausblenden' : 'Pläne');
    setHidden(picker.root, elsewhere || (loaded && !pickerRequested));
    setHidden(idleArea, elsewhere || loaded);
    setHidden(tournamentView, elsewhere || !loaded);
    setHidden(editor.root, !inEditor);
    setHidden(settingsView.root, !inSettings);
    if (!inSettings) settingsView.leave();
    setHidden(musicView.root, !inMusic);
    root.dataset.view = view;
    // Turnieransicht genau auf Fensterhöhe: Die Seite scrollt nie, die Spalten für sich.
    root.classList.toggle('fixed-frame', loaded && !elsewhere && !pickerRequested);

    const slots = panelSlots(loaded);
    place(checklistPanel, slots.checklist);
    place(musicPanel, slots.music);

    if (inEditor) {
      editor.render(state, now);
    } else if (inSettings) {
      settingsView.render(state, now);
    } else if (inMusic) {
      musicView.render(state, now);
    } else if (loaded) {
      mainView.render(state, now);
      blockListView.render(state, now.wall);
    }
  }

  return {
    showBanner,
    /** Optisches Doppel eines Signals (5.8). */
    flashSignal: (kind) => flash.show(kind),
    /** Rückfrage nach der Wiederherstellung eines Stands von einem anderen Tag (4.2). */
    askAfterRestore: (savedAt) => actions.askAfterRestore(savedAt),
    /** Beendet einen laufenden Latenztest ohne Übernahme (Hintergrund bzw. Standby, 9.2). */
    stopLatencyTest: () => settingsView.leave(),
    /** Startet die Darstellung (nach dem Bereitstellen der Pläne). */
    async start() {
      await picker.refresh();
      window.requestAnimationFrame(render);
      document.body.dataset.ready = 'true';
    },
  };
}
