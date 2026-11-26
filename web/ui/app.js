// Oberfläche – Stand Phase 0: Rahmen mit Kopfzeile, Uhrzeit, Banner und
// Statuszeile. Die Oberfläche enthält keine Fachlogik; sie liest den Zustand
// nur über Abfragefunktionen des Kerns (11.4).

import { lastTickAt } from '../core/queries.js';

const timeFormat = new Intl.DateTimeFormat('de-DE', {
  hour: '2-digit', minute: '2-digit', second: '2-digit',
});

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * @param {HTMLElement} root
 * @param {{ platform: object }} deps
 */
export function mountApp(root, { platform }) {
  const header = element('header', 'app-header');
  header.append(element('h1', 'app-title', 'Turniermanager'));
  const platformInfo = element('span', 'app-info', '');
  header.append(platformInfo);

  const banners = element('div', 'banners');
  banners.setAttribute('role', 'status');
  banners.setAttribute('aria-live', 'polite');

  const main = element('main', 'app-main');
  const clock = element('div', 'wall-clock', '--:--:--');
  clock.dataset.testid = 'wall-clock';
  const hint = element('p', 'phase-hint', 'Grundgerüst (Phase 0) – noch keine Turnierfunktionen.');
  main.append(clock, hint);

  const footer = element('footer', 'app-footer');
  const tickStatus = element('span', 'tick-status', 'Takt: –');
  tickStatus.dataset.testid = 'tick-status';
  footer.append(tickStatus);

  root.replaceChildren(header, banners, main, footer);

  platform.system.getInfo().then(
    ({ appVersion, platform: name }) => { platformInfo.textContent = `Version ${appVersion} · ${name}`; },
    () => { platformInfo.textContent = ''; },
  );

  let store = null;

  function render() {
    clock.textContent = timeFormat.format(new Date());
    const tick = store ? lastTickAt(store.getState()) : null;
    tickStatus.textContent = tick ? 'Takt: läuft' : 'Takt: –';
    window.requestAnimationFrame(render);
  }
  window.requestAnimationFrame(render);

  return {
    /** Verbindet die Oberfläche mit dem Laufzeit-Store. */
    connect(newStore) {
      store = newStore;
    },

    /** Ungefragte Meldung: nie modal, blockiert keine Bedienung (10.1). */
    showBanner(message) {
      const banner = element('div', 'banner', message);
      const close = element('button', 'banner-close', '×');
      close.type = 'button';
      close.setAttribute('aria-label', 'Meldung schließen');
      close.addEventListener('click', () => banner.remove());
      banner.append(close);
      banners.append(banner);
    },
  };
}
