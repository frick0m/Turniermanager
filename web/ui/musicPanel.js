// Musiksteuerung in der Hauptansicht (Spezifikation 7.3, 10): laufender Titel
// mit Spielzeit, folgender Titel, Start/Pause/Stopp, vorheriger/nächster Titel,
// Zufall, Wiederholen und Lautstärke. Wiedergabe nur, wenn Musik erlaubt ist –
// sonst ein optischer Hinweis (10.1). Liest nur die Sicht des Controllers.

import { MusicStatus } from '../runtime/musicController.js';
import { button, el, iconButton, setHidden, setIcon, setText } from './dom.js';
import { formatElapsed } from './format.js';

const STATUS_LABELS = Object.freeze({
  [MusicStatus.PLAYING]: 'läuft',
  [MusicStatus.PAUSED]: 'pausiert',
  [MusicStatus.STOPPING]: 'wird ausgeblendet',
  [MusicStatus.STOPPED]: 'aus',
});

/**
 * @param {object} deps
 * @param {ReturnType<import('../runtime/musicController.js').createMusicController>} deps.music
 * @param {(message: string) => void} deps.showHint
 * @param {() => void} deps.onOpenMusicView
 */
export function createMusicPanel({ music, showHint, onOpenMusicView }) {
  /** Aktion ausführen und einen Hinweis zeigen, falls sie nicht möglich ist. */
  const run = (action) => async () => {
    const result = await action();
    if (result && !result.ok && result.hint) showHint(result.hint);
  };

  const statusChip = el('span', { class: 'music-status', dataset: { testid: 'music-status' } });
  const title = el('span', { class: 'music-title', dataset: { testid: 'music-title' } });
  const time = el('span', { class: 'music-time' });
  const upcoming = el('div', { class: 'music-next', dataset: { testid: 'music-next' } });
  const notAllowed = el('div', { class: 'music-note', text: 'Musik nur in Pausenblöcken' });

  const previous = iconButton('previous', run(() => music.previous()), { class: 'music-button', title: 'Vorheriger Titel', testid: 'music-previous' });
  const playPause = iconButton('play', run(() => (music.view().status === MusicStatus.PLAYING ? music.pause() : music.play())), {
    class: 'music-button music-play', title: 'Start / Pause', testid: 'music-play',
  });
  const stop = iconButton('stop', run(() => music.stop()), { class: 'music-button', title: 'Stopp (blendet aus)', testid: 'music-stop' });
  const next = iconButton('next', run(() => music.next()), { class: 'music-button', title: 'Nächster Titel', testid: 'music-next-track' });

  const shuffle = button('Zufall', () => music.toggleShuffle(), { class: 'music-toggle', testid: 'music-shuffle' });
  const repeat = button('Wiederholen', () => music.toggleRepeat(), { class: 'music-toggle', testid: 'music-repeat' });

  const volume = el('input', {
    class: 'volume-slider music-volume',
    attrs: { type: 'range', min: '0', max: '100', step: '5', 'aria-label': 'Lautstärke der Musik' },
    dataset: { testid: 'music-volume' },
  });
  const volumeValue = el('span', { class: 'volume-value' });
  volume.addEventListener('input', () => {
    setText(volumeValue, `${volume.value} %`);
    music.setVolume(Number(volume.value) / 100, { save: false });
  });
  volume.addEventListener('change', () => {
    music.setVolume(Number(volume.value) / 100);
    volume.blur();
  });

  // Im Spielblock ist die Musik gesperrt: Neben dem Ablauf bleibt dann nur ein
  // Knopf zum Aufklappen (styles.css, nur in der rechten Spalte). Jeder neue
  // Spielblock klappt sie wieder ein.
  let expandedWhileLocked = false;
  let wasAllowed = true;
  const collapseToggle = button('', () => {
    expandedWhileLocked = !expandedWhileLocked;
    renderCollapse();
  }, { class: 'music-collapse', testid: 'music-collapse' });

  const root = el('section', { class: 'panel music-panel', dataset: { testid: 'music-panel' } }, [
    collapseToggle,
    el('div', { class: 'music-head' }, [
      el('h2', { class: 'panel-title', text: 'Musik' }),
      statusChip,
      button('Playlist …', () => onOpenMusicView(), { class: 'music-edit', testid: 'open-music', title: 'Playlist bearbeiten' }),
    ]),
    el('div', { class: 'music-now' }, [title, time]),
    upcoming,
    notAllowed,
    el('div', { class: 'music-buttons' }, [previous, playPause, stop, next]),
    el('div', { class: 'music-toggles' }, [shuffle, repeat]),
    el('label', { class: 'music-volume-row' }, [el('span', { class: 'field-label', text: 'Lautstärke' }), volume, volumeValue]),
  ]);

  let renderedVersion = -1;

  function renderCollapse() {
    const collapsed = !wasAllowed && !expandedWhileLocked;
    root.classList.toggle('collapsed', collapsed);
    setText(collapseToggle, collapsed ? 'Musik · gesperrt' : 'Musik einklappen');
  }

  function renderState(view) {
    root.dataset.status = view.status;
    root.classList.toggle('not-allowed', !view.allowed);
    if (view.allowed !== wasAllowed) {
      wasAllowed = view.allowed;
      expandedWhileLocked = false;
      renderCollapse();
    }
    setText(statusChip, view.allowed || view.status !== MusicStatus.STOPPED ? STATUS_LABELS[view.status] : 'gesperrt');
    setHidden(notAllowed, view.allowed);
    setText(title, view.current
      ? `${view.current.preview ? 'Vorhören: ' : ''}${view.current.label}`
      : (view.summary.count === 0 ? 'Playlist leer' : '–'));
    setText(upcoming, view.upcoming ? `Danach: ${view.upcoming.label}` : (view.summary.count > 0 ? 'Danach: Ende der Playlist' : ''));
    setIcon(playPause, view.status === MusicStatus.PLAYING ? 'pause' : 'play');
    shuffle.setAttribute('aria-pressed', String(view.shuffle));
    repeat.setAttribute('aria-pressed', String(view.repeat));
    if (document.activeElement !== volume) {
      volume.value = String(Math.round(view.volume * 100));
      setText(volumeValue, `${volume.value} %`);
    }
  }

  return {
    root,
    /** Pro Bild: Zustand nur nach Änderungen, Spielzeit laufend. */
    render() {
      const view = music.view();
      if (view.version !== renderedVersion) {
        renderedVersion = view.version;
        renderState(view);
      }
      const progress = music.progress();
      setText(time, progress
        ? `${formatElapsed(progress.positionMs)}${progress.durationMs ? ` / ${formatElapsed(progress.durationMs)}` : ''}`
        : '');
    },
  };
}
