// Feste Leiste mit Hauptzeit, großer Taste, Sync und Rückgängig
// (Spezifikation 8.3, 4.7): Solange ein Turnier läuft, bleibt die Steuerung
// auch im Editor und in den Einstellungen bedienbar.

import * as q from '../core/queries.js';
import { SyncDirection } from '../core/time.js';
import { button, el, setHidden, setText } from './dom.js';
import { formatCountdown, formatGameClock, timerStatusLabel } from './format.js';

export function createControlBar(actions) {
  const blockName = el('span', { class: 'bar-block' });
  const status = el('span', { class: 'bar-status' });
  const time = el('span', { class: 'bar-time', dataset: { testid: 'bar-time' } });
  const primary = button('', () => actions.primary(), { class: 'bar-primary', testid: 'bar-primary' });
  const sync = button('Sync ▼', () => actions.sync(SyncDirection.DOWN), { class: 'bar-sync', title: 'Taste S' });
  const syncUp = button('▲', () => actions.sync(SyncDirection.UP), { class: 'bar-sync bar-sync-up', title: 'Shift+S' });
  const undo = button('', () => actions.undo(), { class: 'bar-undo', testid: 'bar-undo' });
  const root = el('div', { class: 'control-bar', dataset: { testid: 'control-bar' } }, [
    el('div', { class: 'bar-info' }, [blockName, status]), time, primary, sync, syncUp, undo,
  ]);

  const labels = {
    [q.PrimaryAction.START]: 'Start',
    [q.PrimaryAction.PAUSE]: 'Pause',
    [q.PrimaryAction.RESUME]: 'Weiter',
  };

  function render(state, now) {
    const info = q.activeBlockInfo(state);
    if (!info) return;
    const clock = q.gameClock(state, now.mono);
    const countdown = q.clockCountdown(state, now.wall);
    setText(blockName, info.name);
    setText(status, clock ? timerStatusLabel(clock.status) : (countdown?.overdue ? 'überfällig' : ''));
    setText(time, clock ? formatGameClock(clock.remainingMs) : formatCountdown(countdown.remainingMs));
    root.dataset.status = clock ? clock.status : info.type;
    root.classList.toggle('overdue', Boolean(countdown?.overdue));

    const action = q.primaryButton(state, now.mono);
    setText(primary, action.action === q.PrimaryAction.NEXT_BLOCK
      ? `Weiter zu: ${action.targetName}` : (labels[action.action] ?? '–'));
    primary.dataset.action = action.action;
    const syncUnavailable = !q.syncAvailability(state, now.mono).available;
    for (const node of [sync, syncUp]) {
      setHidden(node, !clock);
      node.classList.toggle('unavailable', syncUnavailable);
    }

    // Rückgängig mit sichtbarer Restfrist (4.7), auch nach „Weiter zu …“ aus der Leiste.
    const undoMs = q.undoRemainingMs(state, now.mono);
    setHidden(undo, undoMs === 0);
    setText(undo, `Rückgängig (${Math.ceil(undoMs / 1000)} s)`);
  }

  return { root, render };
}
