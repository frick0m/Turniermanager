// Geräteeinstellungen der Signale (Spezifikation 5.8, 10): Lautstärke, Ton je
// Signal (eingebaut oder eigene Datei), Testton. Einstellungen gelten für das
// Gerät und überdauern ein Turnier.

import { BUILTIN_SOUNDS } from '../audio/sounds.js';
import { LatencyTestSound } from '../audio/latencyTest.js';
import {
  LEAD_STEPS_MS, SIGNAL_KINDS, SIGNAL_LABELS, sameSoundForBoth,
} from '../runtime/signalSettings.js';
import * as q from '../core/queries.js';
import { openDialog } from './dialog.js';
import { button, el, setHidden, setText } from './dom.js';
import { createControlBar } from './controlBar.js';

const FILE_VALUE = 'file';
/** Lizenztexte der mitgelieferten fremden Bausteine. */
const LICENSES_URL = 'lizenzen.txt';
/** Dauer des harten Aufblinkens im Latenztest (E10): an, dann sofort aus. */
const LATENCY_BLINK_MS = 120;
const LATENCY_SOUND_LABELS = Object.freeze({
  [LatencyTestSound.CLICK]: 'Kurzer Ton (alle 2 s)',
  [LatencyTestSound.BUZZER]: 'Reihenwechsel-Ton (alle 3 s)',
});
/** Auswahl der Ausblenddauer der Musik in ms (7.3: Standard ca. 1,5 s, 0 = sofort). */
const FADE_CHOICES_MS = [0, 500, 1000, 1500, 2000, 3000, 5000];

function fadeOption(ms) {
  return el('option', { text: ms === 0 ? 'sofort' : `${String(ms / 1000).replace('.', ',')} s`, attrs: { value: String(ms) } });
}

/**
 * @param {object} deps
 * @param {ReturnType<import('../audio/signalController.js').createSignalController>} deps.signals
 * @param {ReturnType<import('../runtime/musicController.js').createMusicController>} deps.music
 * @param {ReturnType<import('../runtime/logo.js').createLogo>} deps.logo
 * @param {(message: string) => void} deps.showHint
 * @param {ReturnType<import('./actions.js').createActions>} deps.actions
 * @param {() => void} deps.onClose
 * @param {() => Promise<{ status: string }>} deps.openLogFolder Protokollordner im Dateimanager öffnen
 * @param {() => Promise<{ status: string }>} deps.exportLog Protokoll über den Speichern-Dialog sichern (Android)
 */
export function createSettingsView({
  signals, music, logo, actions, showHint, onClose, openLogFolder, exportLog,
}) {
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

  // --- Signal-Vorlauf und Latenztest (Doc/Teil5.md, Paket 5)
  // Außerhalb des Tests speichern die Knöpfe sofort; im Test gilt der Wert nur
  // vorläufig, bis „Übernehmen“ (bzw. „Abbrechen“ stellt den alten wieder her).
  let draftLeadMs = null; // nur während des Latenztests
  let gameRunning = false;
  const leadValue = el('span', { class: 'setting-value lead-value', dataset: { testid: 'lead-value' } });
  const leadButtons = LEAD_STEPS_MS.map((step) => button(`${step > 0 ? '+' : '−'}${Math.abs(step)} ms`, () => changeLead(step), {
    class: 'small-button', testid: `lead-${step}`,
  }));
  const latencyStart = button('Latenztest', () => startLatencyTest(), { class: 'small-button', testid: 'latency-start' });
  const latencyBlink = el('div', { class: 'latency-blink', dataset: { testid: 'latency-blink', count: '0' } });
  const latencySound = el('select', { class: 'select-field', attrs: { 'aria-label': 'Ton im Latenztest' }, dataset: { testid: 'latency-sound' } },
    Object.values(LatencyTestSound).map((sound) => el('option', { text: LATENCY_SOUND_LABELS[sound], attrs: { value: sound } })));
  latencySound.addEventListener('change', () => {
    latencySound.blur();
    signals.startLatencyTest(latencySound.value, blink).catch((error) => showHint(`Latenztest: ${error.message}`));
  });
  const latencyPanel = el('div', { class: 'latency-panel', dataset: { testid: 'latency-panel' } }, [
    latencyBlink,
    el('div', { class: 'latency-controls' }, [
      latencySound,
      button('Übernehmen', () => finishLatencyTest(true), { class: 'small-button', testid: 'latency-apply' }),
      button('Abbrechen', () => finishLatencyTest(false), { class: 'small-button', testid: 'latency-cancel' }),
    ]),
    el('p', { class: 'field-help', text: 'Ton und Aufblinken am Platz des Zeitnehmers vergleichen: Kommt der Ton nach dem Blinken, Vorlauf erhöhen, bis beides zusammenfällt. Am Laptop-Bildschirm einstellen, nicht am Beamer.' }),
  ]);
  let blinkTimer = null;

  function blink({ count }) {
    latencyBlink.dataset.count = String(count);
    setText(latencyBlink, String(count));
    latencyBlink.classList.add('on');
    clearTimeout(blinkTimer);
    blinkTimer = setTimeout(() => latencyBlink.classList.remove('on'), LATENCY_BLINK_MS);
  }

  function currentLeadMs() {
    return draftLeadMs ?? signals.settings.leadMs;
  }

  function renderLead() {
    setText(leadValue, `${currentLeadMs()} ms${draftLeadMs !== null && draftLeadMs !== signals.settings.leadMs ? ' (nicht übernommen)' : ''}`);
    setHidden(latencyPanel, !signals.latencyTestRunning);
    setHidden(latencyStart, signals.latencyTestRunning);
  }

  async function changeLead(step) {
    if (signals.latencyTestRunning) {
      draftLeadMs = signals.previewLead(currentLeadMs() + step);
    } else {
      await signals.update({ leadMs: currentLeadMs() + step });
    }
    renderLead();
  }

  async function startLatencyTest() {
    // Nicht während eines laufenden Spiels (E8): Die Töne würden die Signale stören.
    if (gameRunning) {
      showHint('Latenztest nur, wenn kein Spiel läuft');
      return;
    }
    try {
      await music.stop();
      draftLeadMs = signals.settings.leadMs;
      await signals.startLatencyTest(latencySound.value, blink);
    } catch (error) {
      draftLeadMs = null;
      showHint(`Latenztest konnte nicht starten: ${error.message}`);
    }
    renderLead();
  }

  async function finishLatencyTest(apply) {
    if (!signals.latencyTestRunning) return;
    signals.stopLatencyTest();
    const chosen = draftLeadMs;
    draftLeadMs = null;
    if (apply && chosen !== null) await signals.update({ leadMs: chosen });
    else signals.revertLead();
    clearTimeout(blinkTimer);
    latencyBlink.classList.remove('on');
    renderLead();
  }

  // --- Musik (7.1, 7.3): Musikordner und Ausblenddauer
  const musicFolderName = el('span', { class: 'setting-value', dataset: { testid: 'settings-music-folder' } });
  const musicFolderProblem = el('p', { class: 'settings-warning' });
  const fadeSelect = el('select', { class: 'select-field', attrs: { 'aria-label': 'Ausblenddauer der Musik' }, dataset: { testid: 'music-fade' } },
    FADE_CHOICES_MS.map(fadeOption));
  fadeSelect.addEventListener('change', () => {
    music.setFadeMs(Number(fadeSelect.value));
    fadeSelect.blur();
  });
  const chooseMusicFolder = button('Ordner wählen …', async () => {
    try {
      await music.chooseFolder();
    } catch (error) {
      showHint(`Musikordner konnte nicht gewählt werden: ${error.message}`);
    }
  }, { class: 'small-button', testid: 'settings-choose-music-folder' });

  let renderedMusicVersion = -1;
  function renderMusic() {
    const view = music.view();
    if (view.version === renderedMusicVersion) return;
    renderedMusicVersion = view.version;
    setText(musicFolderName, view.folder ? view.folder.name : 'kein Ordner gewählt');
    setText(musicFolderProblem, view.folderProblem ?? '');
    setHidden(musicFolderProblem, !view.folderProblem);
    // Gespeicherter Wert, der nicht in der Auswahl steht, bleibt als eigene Option sichtbar.
    if (!fadeSelect.querySelector(`option[value="${view.fadeMs}"]`)) fadeSelect.append(fadeOption(view.fadeMs));
    if (document.activeElement !== fadeSelect) fadeSelect.value = String(view.fadeMs);
  }

  // --- Eigenes Logo (10.2)
  const logoName = el('span', { class: 'setting-value', dataset: { testid: 'settings-logo-name' } });
  const logoAction = (action, failure) => async () => {
    try {
      await action();
    } catch (error) {
      showHint(`${failure}: ${error.message}`);
    }
  };
  const chooseLogo = button('Logo wählen …', logoAction(() => logo.choose(), 'Logo konnte nicht übernommen werden'), { class: 'small-button', testid: 'choose-logo' });
  const removeLogo = button('Logo entfernen', logoAction(() => logo.remove(), 'Logo konnte nicht entfernt werden'), { class: 'small-button', testid: 'remove-logo' });
  let renderedLogoVersion = -1;
  function renderLogo() {
    if (logo.version === renderedLogoVersion) return;
    renderedLogoVersion = logo.version;
    setText(logoName, logo.name ?? 'kein eigenes Logo');
    setHidden(removeLogo, logo.name === null);
  }

  // --- Über (11.3): Version, Plattform, Lizenz
  const aboutVersion = el('span', { class: 'app-info', dataset: { testid: 'about-version' } });
  // Technisches Protokoll (11.5 Nr. 16): Der Ordner liegt versteckt im App-Datenverzeichnis.
  const openLog = button('Protokollordner öffnen', async () => {
    try {
      const result = await openLogFolder();
      if (result.status === 'unavailable') showHint('Auf dieser Plattform gibt es keinen Protokollordner.');
    } catch (error) {
      showHint(`Protokollordner konnte nicht geöffnet werden: ${error.message}`);
    }
  }, { class: 'small-button', testid: 'open-log-folder' });
  // Unter Android ist der App-Speicher nicht einsehbar (Doc/Android.md, Entscheidung 5).
  const saveLog = button('Protokoll exportieren …', async () => {
    try {
      if ((await exportLog()).status === 'ok') showHint('Protokoll gespeichert');
    } catch (error) {
      showHint(`Protokoll konnte nicht gespeichert werden: ${error.message}`);
    }
  }, { class: 'small-button', testid: 'export-log' });
  setHidden(saveLog, true);
  const showLicenses = button('Lizenzen anzeigen …', async () => {
    try {
      const response = await fetch(LICENSES_URL);
      if (!response.ok) throw new Error(`Datei fehlt (${response.status})`);
      const content = el('pre', { class: 'dialog-document', text: await response.text(), attrs: { tabindex: '0' }, dataset: { testid: 'licenses' } });
      await openDialog({ title: 'Lizenzen', content, actions: [], cancelLabel: 'Schließen' });
    } catch (error) {
      showHint(`Lizenzen konnten nicht angezeigt werden: ${error.message}`);
    }
  }, { class: 'small-button', testid: 'show-licenses' });

  const root = el('section', { class: 'settings-view', dataset: { testid: 'settings-view' } }, [
    el('div', { class: 'editor-head' }, [
      el('h2', { class: 'editor-title', text: 'Einstellungen' }),
      el('span', { class: 'spacer' }),
      button('Zurück', async () => { await finishLatencyTest(false); onClose(); }, { class: 'editor-button', testid: 'settings-back' }),
    ]),
    el('section', { class: 'panel settings-panel' }, [
      el('h3', { class: 'panel-title', text: 'Signale' }),
      el('div', { class: 'setting-row' }, [el('span', { class: 'field-label', text: 'Lautstärke' }), volumeInput, volumeValue]),
      ...SIGNAL_KINDS.map(soundRow),
      warning,
      el('p', { class: 'field-help', text: 'Eigene Tondateien werden in das App-Datenverzeichnis kopiert. Die Lautstärke der Signale ist unabhängig von der Musik.' }),
      el('div', { class: 'setting-row' }, [
        el('span', { class: 'field-label', text: 'Signal-Vorlauf' }), leadValue, ...leadButtons, latencyStart,
      ]),
      el('p', { class: 'field-help', text: 'Gleicht die Verzögerung der Anlage aus, die das System nicht selbst meldet. Am Platz des Zeitnehmers per Latenztest einstellen.' }),
      latencyPanel,
    ]),
    el('section', { class: 'panel settings-panel' }, [
      el('h3', { class: 'panel-title', text: 'Musik' }),
      el('div', { class: 'setting-row' }, [el('span', { class: 'field-label', text: 'Musikordner' }), musicFolderName, chooseMusicFolder]),
      musicFolderProblem,
      el('div', { class: 'setting-row' }, [el('span', { class: 'field-label', text: 'Ausblenden' }), fadeSelect]),
      el('p', { class: 'field-help', text: 'Die Musik wird beim Umschalten auf einen Spiel- oder Penaltyblock und bei „Stopp“ ausgeblendet. Musikdateien werden nicht kopiert; die Playlist bearbeiten Sie in der Ansicht „Musik“.' }),
    ]),
    el('section', { class: 'panel settings-panel' }, [
      el('h3', { class: 'panel-title', text: 'Eigenes Logo' }),
      el('div', { class: 'setting-row' }, [el('span', { class: 'field-label', text: 'Logo' }), logoName, chooseLogo, removeLogo]),
      el('p', { class: 'field-help', text: 'PNG, JPG oder SVG, z. B. das Logo des ausrichtenden Vereins. Das Bild wird in das App-Datenverzeichnis kopiert und in der Kopfzeile angezeigt.' }),
    ]),
    el('section', { class: 'panel settings-panel', dataset: { testid: 'about' } }, [
      el('h3', { class: 'panel-title', text: 'Über' }),
      el('p', { class: 'about-line' }, [el('strong', { text: 'Turniermanager' }), ' ', aboutVersion]),
      el('p', { class: 'field-help', text: 'Zeitliche Steuerung von Eishockey-Turnieren – offline, ohne Konto und ohne Cloud. Open Source unter der MIT-Lizenz, vereinsneutral.' }),
      el('div', { class: 'setting-row' }, [el('span', { class: 'field-label', text: 'Protokoll' }), openLog, saveLog]),
      el('p', { class: 'field-help', text: 'Technisches Protokoll mit Signalen, Bedienschritten und Fehlern, ohne Turnierinhalte. Bei Problemen mit Signalen zuerst dort nachsehen.' }),
      el('div', { class: 'setting-row' }, [el('span', { class: 'field-label', text: 'Fremde Bausteine' }), showLicenses]),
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
    renderLead();
  }

  root.append(controlBar.root);

  return {
    root,
    open: render,
    /** Steuerleiste nur bei laufendem Turnier. */
    /** Versionsanzeige unter „Über“ (11.3). */
    setInfo({ appVersion, platform }) {
      setHidden(openLog, platform === 'capacitor');
      setHidden(saveLog, platform !== 'capacitor');
      setText(aboutVersion, `Version ${appVersion} · Plattform ${platform}`);
    },
    /** Ansicht verlassen: ein laufender Latenztest endet ohne Übernahme. */
    leave() {
      if (signals.latencyTestRunning) finishLatencyTest(false);
    },
    render(state, now) {
      renderMusic();
      renderLogo();
      gameRunning = q.gameClock(state, now.mono)?.status === q.TimerStatus.RUNNING;
      if (gameRunning && signals.latencyTestRunning) {
        finishLatencyTest(false);
        showHint('Latenztest beendet – ein Spiel läuft');
      }
      const running = q.hasTournament(state);
      setHidden(controlBar.root, !running);
      if (running) controlBar.render(state, now);
    },
  };
}
