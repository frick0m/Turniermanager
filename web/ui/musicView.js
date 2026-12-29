// Ansicht „Musik“ (Spezifikation 7.1, 7.2): Titel des Musikordners mit Suche
// und Vorhören, Playlist bearbeiten (hinzufügen, entfernen, Reihenfolge per
// Ziehen oder ↑/↓, leeren), Export und Import. Jederzeit erreichbar; die feste
// Steuerleiste und die Musiksteuerung bleiben dabei sichtbar.

import * as q from '../core/queries.js';
import { button, el, iconButton, setHidden, setText } from './dom.js';
import { confirmDialog, messageDialog } from './dialog.js';
import { createControlBar } from './controlBar.js';
import { formatElapsed } from './format.js';

/** So viele Treffer der Ordnerliste werden höchstens gezeigt (Bedienbarkeit, Rechenzeit). */
const MAX_FOLDER_ROWS = 300;
const MAX_LISTED_MISSING = 10;

/**
 * @param {object} deps
 * @param {ReturnType<import('../runtime/musicController.js').createMusicController>} deps.music
 * @param {ReturnType<import('./actions.js').createActions>} deps.actions
 * @param {(message: string) => void} deps.showHint
 * @param {(message: string, id?: string) => void} deps.showBanner
 * @param {() => void} deps.onClose
 */
export function createMusicView({ music, actions, showHint, showBanner, onClose }) {
  const controlBar = createControlBar(actions);
  const showResult = (result) => {
    if (result && !result.ok && result.hint) showHint(result.hint);
  };

  // ------------------------------------------------------------ Musikordner
  const folderName = el('span', { class: 'music-folder-name', dataset: { testid: 'music-folder-name' } });
  const folderProblem = el('p', { class: 'settings-warning' });
  const search = el('input', {
    class: 'text-field music-search',
    attrs: { type: 'search', placeholder: 'Suchen …', 'aria-label': 'Titel suchen', autocomplete: 'off' },
    dataset: { testid: 'music-search' },
  });
  search.addEventListener('input', () => renderFolder(music.view()));
  search.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') search.blur();
  });
  const folderList = el('ul', { class: 'music-list', dataset: { testid: 'music-folder-list' } });
  const folderMore = el('p', { class: 'field-help' });

  async function chooseFolder() {
    try {
      await music.chooseFolder();
    } catch (error) {
      showBanner(`Musikordner konnte nicht gewählt werden: ${error.message}`);
    }
  }

  const folderPanel = el('section', { class: 'panel music-column' }, [
    el('div', { class: 'music-column-head' }, [
      el('h3', { class: 'panel-title', text: 'Musikordner' }),
      folderName,
      el('span', { class: 'spacer' }),
      button('Ordner wählen …', chooseFolder, { class: 'small-button', testid: 'music-choose-folder' }),
      button('Neu einlesen', () => music.reloadFolder(), { class: 'small-button', testid: 'music-reload' }),
    ]),
    folderProblem,
    el('div', { class: 'music-column-head' }, [
      search,
      button('Alle hinzufügen', () => music.addAllTracks(), { class: 'small-button', testid: 'music-add-all' }),
    ]),
    folderList,
    folderMore,
  ]);

  function folderRow(track) {
    return el('li', { class: 'music-row' }, [
      el('span', { class: 'music-row-label', text: track.label, attrs: { title: track.name } }),
      iconButton('play', async () => showResult(await music.preview(track.name)), { class: 'music-row-button', title: 'Vorhören' }),
      track.inPlaylist
        ? el('span', { class: 'music-row-mark', text: '✓ in Playlist' })
        : button('+', () => music.addTracks([track.name]), { class: 'music-row-button', title: 'Zur Playlist hinzufügen' }),
    ]);
  }

  function renderFolder(view) {
    setText(folderName, view.folder ? view.folder.name : 'kein Ordner gewählt');
    setText(folderProblem, view.folderProblem ?? '');
    setHidden(folderProblem, !view.folderProblem);
    const term = search.value.trim().toLocaleLowerCase('de');
    const matches = term ? view.folderTracks.filter((t) => t.name.toLocaleLowerCase('de').includes(term)) : view.folderTracks;
    folderList.replaceChildren(...matches.slice(0, MAX_FOLDER_ROWS).map(folderRow));
    setText(folderMore, matches.length > MAX_FOLDER_ROWS
      ? `${matches.length - MAX_FOLDER_ROWS} weitere Titel – Suche verfeinern`
      : (view.folder && view.folderTracks.length === 0 && !view.folderProblem ? 'Im Ordner sind keine abspielbaren Titel.' : ''));
  }

  // ------------------------------------------------------------- Playlist
  const summary = el('p', { class: 'music-summary', dataset: { testid: 'music-summary' } });
  const playlist = el('ol', { class: 'music-list music-playlist', dataset: { testid: 'music-playlist' } });

  async function clearPlaylist() {
    if (await confirmDialog({ title: 'Playlist leeren?', lines: ['Alle Titel werden aus der Playlist entfernt. Die Musikdateien bleiben unverändert.'], confirmLabel: 'Leeren', variant: 'danger' })) {
      music.clearPlaylist();
    }
  }

  async function exportPlaylist() {
    try {
      await music.exportPlaylist();
    } catch (error) {
      showBanner(`Playlist konnte nicht exportiert werden: ${error.message}`);
    }
  }

  async function importPlaylist() {
    let parsed;
    try {
      parsed = await music.readImport();
    } catch (error) {
      showBanner(`Playlist konnte nicht gelesen werden: ${error.message}`);
      return;
    }
    if (!parsed) return;
    if (!parsed.ok) {
      await messageDialog({ title: 'Import nicht möglich', lines: [parsed.error] });
      return;
    }
    const lines = [`${parsed.names.length} Titel gefunden. Die bestehende Playlist wird ersetzt.`];
    if (parsed.missing.length > 0) {
      lines.push(`${parsed.missing.length} Titel fehlen im Musikordner und werden übersprungen:`);
      lines.push(...parsed.missing.slice(0, MAX_LISTED_MISSING));
      if (parsed.missing.length > MAX_LISTED_MISSING) lines.push(`… und ${parsed.missing.length - MAX_LISTED_MISSING} weitere`);
    }
    if (await confirmDialog({ title: 'Playlist importieren?', lines, confirmLabel: 'Playlist ersetzen', variant: 'danger' })) {
      music.applyImport(parsed.names);
    }
  }

  const playlistPanel = el('section', { class: 'panel music-column' }, [
    el('div', { class: 'music-column-head' }, [
      el('h3', { class: 'panel-title', text: 'Playlist' }),
      el('span', { class: 'spacer' }),
      button('Von vorn beginnen', () => music.restartFromBeginning(), { class: 'small-button', testid: 'music-restart' }),
      button('Export …', exportPlaylist, { class: 'small-button', testid: 'music-export' }),
      button('Import …', importPlaylist, { class: 'small-button', testid: 'music-import' }),
      button('Leeren', clearPlaylist, { class: 'small-button danger', testid: 'music-clear' }),
    ]),
    summary,
    playlist,
  ]);

  // Reihenfolge per Ziehen (Maus) – für Touch gibt es ↑/↓.
  let dragFrom = null;

  function playlistRow(track, index, count) {
    const states = [];
    if (track.current) states.push('läuft');
    else if (track.played) states.push('gespielt');
    if (track.missing) states.push('fehlt im Musikordner');
    else if (track.failed) states.push('nicht abspielbar');
    const row = el('li', {
      class: 'music-row',
      attrs: { draggable: 'true' },
      dataset: { index: String(index), testid: `playlist-${index}` },
    }, [
      el('span', { class: 'music-row-handle', text: '⋮⋮', attrs: { 'aria-hidden': 'true' } }),
      // Dauer und Status unter dem Titel: Daneben bliebe ihm neben den drei Tasten kaum Breite.
      el('div', { class: 'music-row-text' }, [
        el('span', { class: 'music-row-label', text: track.label, attrs: { title: track.name } }),
        el('span', { class: 'music-row-meta', text: [track.durationMs ? formatElapsed(track.durationMs) : '', ...states].filter(Boolean).join(' · ') }),
      ]),
      button('↑', () => music.moveTrack(index, index - 1), { class: 'music-row-button', title: 'Nach oben' }),
      button('↓', () => music.moveTrack(index, index + 1), { class: 'music-row-button', title: 'Nach unten' }),
      button('✕', () => music.removeTrack(index), { class: 'music-row-button', title: 'Entfernen' }),
    ]);
    row.classList.toggle('missing', track.missing || track.failed);
    row.classList.toggle('played', track.played && !track.current);
    row.classList.toggle('current', track.current);
    const [up, down] = row.querySelectorAll('.music-row-button');
    up.disabled = index === 0;
    down.disabled = index === count - 1;
    row.addEventListener('dragstart', (event) => {
      dragFrom = index;
      event.dataTransfer.effectAllowed = 'move';
    });
    row.addEventListener('dragover', (event) => {
      if (dragFrom === null) return;
      event.preventDefault();
      row.classList.add('drop-target');
    });
    row.addEventListener('dragleave', () => row.classList.remove('drop-target'));
    row.addEventListener('drop', (event) => {
      event.preventDefault();
      row.classList.remove('drop-target');
      if (dragFrom !== null) music.moveTrack(dragFrom, index);
      dragFrom = null;
    });
    row.addEventListener('dragend', () => { dragFrom = null; });
    return row;
  }

  function renderPlaylist(view) {
    const s = view.summary;
    const duration = s.durationMs > 0 ? formatElapsed(s.durationMs) : '0:00';
    setText(summary, `${s.count} Titel · ${s.unknownDurations > 0 ? 'mindestens ' : ''}${duration} · ${s.unplayed} noch nicht gespielt`);
    playlist.replaceChildren(...view.playlist.map((track, index) => playlistRow(track, index, view.playlist.length)));
  }

  const musicSlot = el('div', { class: 'music-view-panel' });
  const root = el('section', { class: 'music-view', dataset: { testid: 'music-view' } }, [
    el('div', { class: 'editor-head' }, [
      el('h2', { class: 'editor-title', text: 'Musik' }),
      el('span', { class: 'spacer' }),
      button('Zurück', () => onClose(), { class: 'editor-button', testid: 'music-back' }),
    ]),
    el('div', { class: 'music-columns' }, [folderPanel, playlistPanel, musicSlot]),
    controlBar.root,
  ]);

  let renderedVersion = -1;

  return {
    root,
    /** Platz für die Musiksteuerung (wird von app.js eingehängt). */
    musicSlot,
    render(state, now) {
      const view = music.view();
      if (view.version !== renderedVersion) {
        renderedVersion = view.version;
        renderFolder(view);
        renderPlaylist(view);
      }
      const running = q.hasTournament(state);
      setHidden(controlBar.root, !running);
      if (running) controlBar.render(state, now);
    },
  };
}
