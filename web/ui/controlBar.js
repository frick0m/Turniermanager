// Feste Leiste mit Hauptzeit, großer Taste und Sync (Spezifikation 8.3):
// Solange ein Turnier läuft, bleibt die Steuerung auch im Editor bedienbar.

import * as q from '../core/queries.js';
import { button, el, setHidden, setText } from './dom.js';
import { formatCountdown, formatGameClock, timerStatusLabel } from './format.js';

export function createControlBar(actions) {
  const blockName = el('span', { class: 'bar-block' });
  const status = el('span', { class: 'bar-status' });
  const time = el('span', { class: 'bar-time', dataset: { testid: 'bar-time' } });
  const primary = button('', () => actions.primary(), { class: 'bar-primary', testid: 'bar-primary' });
  const sync = button('Sync', () => actions.sync(), { class: 'bar-sync' });
  const root = el('div', { class: 'control-bar', dataset: { testid: 'control-bar' } }, [
    el('div', { class: 'bar-info' }, [blockName, status]), time, primary, sync,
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

    const button = q.primaryButton(state, now.mono);
    setText(primary, button.action === q.PrimaryAction.NEXT_BLOCK
      ? `Weiter zu: ${button.targetName}` : (labels[button.action] ?? '–'));
    primary.dataset.action = button.action;
    setHidden(sync, !clock);
    sync.classList.toggle('unavailable', !q.syncAvailability(state, now.mono).available);
  }

  return { root, render };
}
