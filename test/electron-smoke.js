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
      tick: document.querySelector('[data-testid="tick-status"]')?.textContent ?? null,
      info: document.querySelector('.app-info')?.textContent ?? '',
    })`),
    (r) => r.tick === 'Takt: läuft' && r.info !== '',
  );

  check(page.url === 'app://local/index.html', 'Oberfläche über app:// geladen', page.url);
  check(page.bridge === 'object' && page.bridgeKeys.join() === 'system', 'Preload-Brücke tmBridge mit Thema system', page.bridgeKeys.join());
  check(page.require === 'undefined' && page.process === 'undefined', 'kein Node-Zugriff im Renderer', `require=${page.require}, process=${page.process}`);
  check(page.tick === 'Takt: läuft', 'Kern läuft (Takt-Ereignisse)', String(page.tick));
  check(page.info.includes('electron'), 'Plattform „electron“ gewählt', page.info);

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
