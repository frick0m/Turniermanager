// Blockliste mit Status und Sprungfunktion (Spezifikation 4.6, 6.3).

import * as q from '../core/queries.js';
import { el } from './dom.js';
import { blockTypeLabel, formatGameClock, formatTimeOfDay, listStatusLabel } from './format.js';

export function createBlockListView(actions) {
  const list = el('ol', { class: 'block-list', dataset: { testid: 'block-list' } });
  const root = el('aside', { class: 'block-list-panel' }, [
    el('h2', { class: 'panel-title', text: 'Ablauf' }),
    list,
  ]);
  let signature = '';
  let revealedIndex = null;

  function row(block) {
    const details = [`${block.durationMinutes} min`, blockTypeLabel(block.type)];
    if (block.withoutInterval) details.push('ohne Reihenzeit');
    let statusText = block.status === q.BlockListStatus.INTERRUPTED
      ? `${listStatusLabel(block.status)} (${formatGameClock(block.interruptedRemainingMs)})`
      : listStatusLabel(block.status);
    if (block.overdue) statusText += ' · überfällig';

    const entry = el('button', {
      class: 'block-entry',
      attrs: { type: 'button', 'aria-current': block.status === q.BlockListStatus.ACTIVE ? 'step' : 'false' },
      dataset: { status: block.status, type: block.type, testid: `block-${block.index}` },
    }, [
      el('span', { class: 'block-time', text: formatTimeOfDay(block.plannedStartMs) }),
      el('span', { class: 'block-title', text: block.name }),
      el('span', { class: 'block-details', text: details.join(' · ') }),
      el('span', { class: 'block-status', text: statusText }),
    ]);
    entry.addEventListener('click', () => {
      entry.blur();
      actions.jumpTo(block.index);
    });
    if (block.withoutInterval) entry.classList.add('without-interval');
    if (block.overdue) entry.classList.add('overdue');
    return el('li', {}, [entry]);
  }

  /**
   * Rollt nur die Liste (nie die Seite): Der vorherige Block steht oben, der
   * aktive direkt darunter. Ohne eigenen Bildlauf (Hochformat) wirkungslos.
   */
  function reveal(index) {
    const item = list.querySelector(`[data-testid="block-${index}"]`)?.parentElement;
    const target = item?.previousElementSibling ?? item;
    if (!target) return;
    list.scrollTop += target.getBoundingClientRect().top - list.getBoundingClientRect().top;
  }

  function render(state, wall) {
    const blocks = q.blockList(state, wall);
    const next = JSON.stringify(blocks);
    if (next === signature) return;
    signature = next;
    list.replaceChildren(...blocks.map(row));
    // Nur bei einem Blockwechsel nachführen, damit ein Blick voraus erhalten bleibt.
    const activeIndex = blocks.find((block) => block.status === q.BlockListStatus.ACTIVE)?.index ?? null;
    if (activeIndex !== null && activeIndex !== revealedIndex) reveal(activeIndex);
    revealedIndex = activeIndex;
  }

  return { root, render };
}
