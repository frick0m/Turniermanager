// Electron-Smoke-Test (Spezifikation 11): startet die echte Anwendung und prüft
// Sicherheitsvorgaben, Laden über app://, Preload-Brücke, Takt und node:sqlite.
// Aufruf: npm run test:smoke  (Exit-Code 0 = bestanden)

import { app } from 'electron';

const TIMEOUT_MS = 20_000;
const results = [];
const consoleErrors = [];

function check(condition, description, detail = '') {
  results.push({ ok: Boolean(condition), description, detail });
}

function finish() {
  for (const r of results) {
    console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.description}${r.ok || !r.detail ? '' : ` – ${r.detail}`}`);
  }
  for (const message of consoleErrors) console.log(`FAIL Konsolenfehler: ${message}`);
  const failed = results.filter((r) => !r.ok).length + consoleErrors.length;
  console.log(failed === 0 ? `\nSmoke-Test bestanden (${results.length} Prüfungen).` : `\nSmoke-Test fehlgeschlagen (${failed}).`);
  app.exit(failed === 0 ? 0 : 1);
}

const timeout = setTimeout(() => {
  check(false, 'Test innerhalb der Zeit abgeschlossen', `${TIMEOUT_MS} ms überschritten`);
  finish();
}, TIMEOUT_MS);

async function poll(read, done, { attempts = 100, delayMs = 100 } = {}) {
  let value;
  for (let i = 0; i < attempts; i += 1) {
    value = await read();
    if (done(value)) return value;
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
  return value;
}

async function checkSqlite() {
  try {
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(':memory:');
    const row = db.prepare('SELECT sqlite_version() AS version').get();
    db.close();
    check(true, `node:sqlite verfügbar (SQLite ${row.version}, Node ${process.versions.node})`);
  } catch (error) {
    check(false, 'node:sqlite verfügbar', error.message);
  }
}

// ------------------------------------------------- Bedienablauf (Phase 1)

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function ui(contents) {
  const js = (code) => contents.executeJavaScript(code);
  const sel = (testid) => `document.querySelector('[data-testid="${testid}"]')`;
  return {
    text: (testid) => js(`${sel(testid)}?.textContent ?? null`),
    visible: (testid) => js(`(() => { const n = ${sel(testid)}; return Boolean(n) && !n.closest('[hidden]') && n.offsetParent !== null; })()`),
    click: (testid) => js(`${sel(testid)}.click()`),
    dialogOpen: () => js("Boolean(document.querySelector('dialog[open]'))"),
    focusedTestid: () => js('document.activeElement?.dataset?.testid ?? null'),
    async key(keyCode, modifiers = []) {
      contents.sendInputEvent({ type: 'keyDown', keyCode, modifiers });
      if (keyCode.length === 1) contents.sendInputEvent({ type: 'char', keyCode, modifiers });
      contents.sendInputEvent({ type: 'keyUp', keyCode, modifiers });
      await wait(150);
    },
    async waitForText(testid, expected) {
      return poll(() => js(`${sel(testid)}?.textContent ?? null`), (t) => t === expected, { attempts: 30 });
    },
  };
}

const toSeconds = (mmss) => {
  const [m, s] = String(mmss).split(':').map(Number);
  return m * 60 + s;
};

async function runUiFlow(contents) {
  const u = ui(contents);
  contents.focus();

  const plans = await u.text('plan-list');
  check(plans?.includes('Beispielturnier'), 'Beispielplan beim ersten Start bereitgestellt', String(plans));

  await u.click('load-beispiel');
  check(await u.waitForText('block-name', 'Vorbereitung') === 'Vorbereitung', 'Plan geladen, erster Block aktiv');
  check((await u.text('primary'))?.startsWith('Weiter zu: Spiel 1'), 'Große Taste im Uhrzeitblock: „Weiter zu …“', await u.text('primary'));

  await u.key('Space');
  check(await u.text('block-name') === 'Vorbereitung', 'Leertaste im Uhrzeitblock wechselt nicht den Block');
  check(/Kein Spiel aktiv/.test(await u.text('hint')), 'Leertaste im Uhrzeitblock zeigt Hinweis', await u.text('hint'));

  await u.click('primary');
  await u.waitForText('block-name', 'Spiel 1');
  check(await u.text('status-label') === 'Wartet auf Pfiff', 'Spielblock startet nicht automatisch', await u.text('status-label'));
  check(await u.text('main-time') === '24:00', 'Restzeit = Spieldauer 24:00', await u.text('main-time'));
  check(await u.visible('undo'), 'Rückgängig nach Blockwechsel angeboten');

  await u.key('Space');
  check(await u.text('status-label') === 'Läuft', 'Leertaste startet den Spieltimer', await u.text('status-label'));
  check(!(await u.visible('undo')), 'Start beendet die Rückgängig-Frist');
  await wait(1300);
  const afterRun = await u.text('main-time');
  check(toSeconds(afterRun) < 24 * 60 && toSeconds(afterRun) >= 24 * 60 - 3, 'Restzeit läuft herunter', afterRun);

  await u.key('Space');
  check(await u.text('status-label') === 'Pausiert', 'Leertaste pausiert', await u.text('status-label'));
  const paused = toSeconds(await u.text('main-time'));
  await u.key('Up');
  check(toSeconds(await u.text('main-time')) === paused + 1, 'Pfeil ↑ = +1 s', await u.text('main-time'));
  await u.key('Down', ['shift']);
  check(toSeconds(await u.text('main-time')) === paused - 9, 'Shift+↓ = −10 s', await u.text('main-time'));
  await u.key('S');
  check(/Sync nur bei laufendem Spiel/.test(await u.text('hint')), 'S bei pausiertem Spiel zeigt Hinweis', await u.text('hint'));

  await u.click('next-block');
  await wait(150);
  check(await u.dialogOpen(), '„Nächster Block“ bei pausiertem Spiel fragt nach');
  check(await u.focusedTestid() === 'dialog-cancel', 'Fokus im Dialog auf „Abbrechen“', String(await u.focusedTestid()));
  await u.key('Space');
  check(await u.dialogOpen(), 'Feste Tasten wirken nicht im Dialog');
  await u.key('Escape');
  check(!(await u.dialogOpen()) && await u.text('block-name') === 'Spiel 1', 'Escape bricht ab');

  await u.click('next-block');
  await wait(150);
  await u.click('dialog-confirm');
  await u.waitForText('block-name', 'Pause');
  check(await u.text('block-name') === 'Pause', 'Bestätigter Blockwechsel');
  check(/unterbrochen/.test(await u.text('block-1')), 'Spiel 1 in der Blockliste unterbrochen', await u.text('block-1'));

  await u.click('undo');
  await u.waitForText('block-name', 'Spiel 1');
  check(await u.text('status-label') === 'Pausiert', 'Rückgängig stellt das pausierte Spiel wieder her', await u.text('status-label'));

  await u.click('end-tournament');
  await wait(150);
  await u.click('dialog-confirm');
  await wait(200);
  check(await u.visible('plan-picker'), 'Turnier beendet, Planauswahl sichtbar');
}

async function runChecks(window) {
  const contents = window.webContents;

  const prefs = contents.getLastWebPreferences();
  check(prefs.sandbox === true, 'sandbox: true');
  check(prefs.contextIsolation === true, 'contextIsolation: true');
  check(prefs.nodeIntegration === false, 'nodeIntegration: false');
  const throttling = typeof contents.getBackgroundThrottling === 'function' ? contents.getBackgroundThrottling() : prefs.backgroundThrottling;
  check(throttling === false, 'backgroundThrottling: false', `getBackgroundThrottling=${throttling}, prefs=${prefs.backgroundThrottling}`);
  check(app.hasSingleInstanceLock(), 'Einzelinstanz-Sperre gehalten');

  const page = await poll(
    () => contents.executeJavaScript(`({
      url: location.href,
      bridge: typeof window.tmBridge,
      bridgeKeys: window.tmBridge ? Object.keys(window.tmBridge) : [],
      require: typeof window.require,
      process: typeof window.process,
      ready: document.body.dataset.ready === 'true',
      info: document.querySelector('.app-info')?.textContent ?? '',
    })`),
    (r) => r.ready && r.info !== '',
  );

  check(page.url === 'app://local/index.html', 'Oberfläche über app:// geladen', page.url);
  check(page.bridge === 'object' && page.bridgeKeys.join() === 'system', 'Preload-Brücke tmBridge mit Thema system', page.bridgeKeys.join());
  check(page.require === 'undefined' && page.process === 'undefined', 'kein Node-Zugriff im Renderer', `require=${page.require}, process=${page.process}`);
  check(page.ready, 'Oberfläche bereit');
  check(page.info.includes('electron'), 'Plattform „electron“ gewählt', page.info);

  await runUiFlow(contents);

  try {
    await contents.executeJavaScript('window.tmBridge.system.setKeepAwake(true).then(() => window.tmBridge.system.setKeepAwake(false))');
    check(true, 'Wachhalten über die Brücke schaltbar');
  } catch (error) {
    check(false, 'Wachhalten über die Brücke schaltbar', error.message);
  }

  const status = await contents.executeJavaScript(
    "fetch('app://local/../package.json').then((r) => r.status, () => 'blockiert')",
  );
  check(status === 404 || status === 'blockiert', 'app:// liefert nichts außerhalb von web/', String(status));

  await checkSqlite();
}

app.on('browser-window-created', (_event, window) => {
  window.webContents.on('console-message', (...args) => {
    // Electron ≥ 35: (event) mit event.level; ältere Versionen: (event, level, message).
    const [first] = args;
    const level = typeof args[1] === 'number' ? args[1] : first.level;
    const message = typeof args[1] === 'number' ? args[2] : first.message;
    if (level === 3 || level === 'error') consoleErrors.push(message);
  });
  window.webContents.on('did-fail-load', (_e, code, description) => {
    check(false, 'Oberfläche geladen', `${code} ${description}`);
  });
  window.webContents.once('did-finish-load', async () => {
    try {
      await runChecks(window);
    } catch (error) {
      check(false, 'Smoke-Test ohne Ausnahme', error.stack ?? String(error));
    } finally {
      clearTimeout(timeout);
      finish();
    }
  });
});

await import('../electron/main.js');
