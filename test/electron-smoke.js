// Electron-Smoke-Test (Spezifikation 11): startet die echte Anwendung und prüft
// Sicherheitsvorgaben, Laden über app://, Preload-Brücke, Takt und node:sqlite.
// Aufruf: npm run test:smoke  (Exit-Code 0 = bestanden)

import { app } from 'electron';
import {
  mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

// Reste früherer Läufe aufräumen: Unter Windows halten die Chromium-Hilfsprozesse
// ihre Cache-Dateien beim Beenden noch fest; der Ordner lässt sich erst danach löschen.
const SMOKE_PREFIX = 'tm-smoke-';
for (const name of readdirSync(tmpdir())) {
  if (!name.startsWith(SMOKE_PREFIX)) continue;
  try {
    rmSync(path.join(tmpdir(), name), { recursive: true, force: true });
  } catch { /* noch belegt, beim nächsten Lauf */ }
}

// Eigenes Datenverzeichnis: Der Test fasst nie echte Pläne an.
const userData = mkdtempSync(path.join(tmpdir(), SMOKE_PREFIX));
app.setPath('userData', userData);

// Plan für morgen um 10:00: Datumsprüfung erscheint, Einstieg ist sicher der erste Block.
const tomorrow = new Date();
tomorrow.setDate(tomorrow.getDate() + 1);
const pad = (n) => String(n).padStart(2, '0');
const smokePlan = {
  ...JSON.parse(readFileSync(new URL('../web/assets/plans/beispiel.json', import.meta.url), 'utf8')),
  name: 'Smoketest',
  plannedStart: `${tomorrow.getFullYear()}-${pad(tomorrow.getMonth() + 1)}-${pad(tomorrow.getDate())}T10:00`,
};
mkdirSync(path.join(userData, 'turnierplaene'), { recursive: true });
writeFileSync(path.join(userData, 'turnierplaene', 'smoke.json'), JSON.stringify(smokePlan));

const TIMEOUT_MS = 45_000;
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
  // Erst hier anmelden: Der Hauptprozess schließt die Datenbank vorher in seinem eigenen „exit“-Handler.
  // Was noch belegt ist, räumt der nächste Lauf auf.
  process.on('exit', () => {
    try {
      rmSync(userData, { recursive: true, force: true });
    } catch { /* siehe oben */ }
  });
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
    js,
    text: (testid) => js(`${sel(testid)}?.textContent ?? null`),
    visible: (testid) => js(`(() => { const n = ${sel(testid)}; return Boolean(n) && n.checkVisibility(); })()`),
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
  check(plans?.includes('Smoketest'), 'Plandateien aus dem App-Datenverzeichnis gelistet', String(plans));

  // Plan für morgen: Datumsprüfung, „unverändert laden“ → Einstieg beim ersten Block.
  await u.click('load-smoke');
  await wait(200);
  check(await u.dialogOpen() && /anderen Tag/.test(await u.js("document.querySelector('dialog[open] h2').textContent")), 'Datumsprüfung fragt bei Plan von einem anderen Tag');
  await u.click('dialog-keep');
  check(await u.waitForText('block-name', 'Vorbereitung') === 'Vorbereitung', 'Plan geladen, Einstieg vor Turnierstart: erster Block');
  check((await u.text('primary'))?.startsWith('Weiter zu: Spiel 1'), 'Große Taste im Uhrzeitblock: „Weiter zu …“', await u.text('primary'));
  check(/^\d+:\d{2}:\d{2}$/.test(await u.text('main-time')), 'Countdown im Uhrzeitblock ab 60 min als H:MM:SS', await u.text('main-time'));
  check(/geplant 11:15/.test(await u.text('next-timing')), 'Zeit bis zum nächsten Block mit geplantem Start', await u.text('next-timing'));
  check(/^Zeitplan: /.test(await u.text('deviation')), 'Zeitplanabweichung angezeigt', await u.text('deviation'));
  await u.click('clock-plus5');
  await wait(100);
  check(/geplant 11:20/.test(await u.text('next-timing')), 'Pause anpassen +5 min verschiebt den nächsten Block', await u.text('next-timing'));

  await u.key('Space');
  check(await u.text('block-name') === 'Vorbereitung', 'Leertaste im Uhrzeitblock wechselt nicht den Block');
  check(/Kein Spiel aktiv/.test(await u.text('hint')), 'Leertaste im Uhrzeitblock zeigt Hinweis', await u.text('hint'));

  await u.click('primary');
  await u.waitForText('block-name', 'Spiel 1');
  check(await u.text('status-label') === 'Wartet auf Pfiff', 'Spielblock startet nicht automatisch', await u.text('status-label'));
  check(await u.text('main-time') === '24:00', 'Restzeit = Spieldauer 24:00', await u.text('main-time'));
  const digitShare = await u.js(`(() => {
    const el = document.querySelector('[data-testid="main-time"]');
    const range = document.createRange();
    range.selectNodeContents(el);
    const canvas = document.createElement('canvas').getContext('2d');
    const style = getComputedStyle(el);
    canvas.font = style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily;
    const m = canvas.measureText('0123456789');
    return (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) / window.innerHeight;
  })()`);
  check(digitShare >= 0.2, 'Hauptzeit: Ziffernhöhe mindestens 20 % der Fensterhöhe (10)', digitShare.toFixed(3));

  check(await u.visible('undo'), 'Rückgängig nach Blockwechsel angeboten');

  // „für alle folgenden Spiele übernehmen“ (4.4, 4.12): zunächst aus, Wert angezeigt, setzt die Vorgabe.
  check(!(await u.js("document.querySelector('[data-testid=\"duration-all\"]').checked")), 'Häkchen „für alle folgenden Spiele“ zunächst aus');
  check(/übernehmen \(24:00\)/.test(await u.js("document.querySelector('[data-testid=\"duration-all\"]').parentElement.textContent")), 'Häkchen zeigt den Wert');
  await u.click('duration-all');
  await wait(100);
  check(/^Ab jetzt alle Spiele: 24 min/.test(await u.text('defaults-text')), 'Anhaken setzt die Vorgabe', await u.text('defaults-text'));
  await u.click('duration-all');
  await wait(100);
  check(await u.visible('defaults-text'), 'Abhaken hebt die Vorgabe nicht auf');
  await u.click('defaults-clear');
  await wait(100);
  check(!(await u.visible('defaults-text')), '„Vorgabe aufheben“ hebt sie auf');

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

  // Signale (5.4–5.8): Klänge vorbereitet, Buzzer an der Marke 23:00 mit optischem Doppel.
  check(await u.js("document.body.dataset.signalsReady === 'true'"), 'Signaltöne per Klangsynthese vorbereitet');
  const sounds = await u.js(`import('./audio/sounds.js').then(async ({ BUILTIN_SOUNDS, renderBuiltinSound }) => {
    const result = {};
    for (const { id } of BUILTIN_SOUNDS) {
      const buffer = await renderBuiltinSound(id);
      const data = buffer.getChannelData(0);
      let peak = 0;
      for (const v of data) peak = Math.max(peak, Math.abs(v));
      result[id] = { peak, seconds: buffer.duration };
    }
    return result;
  })`);
  check(Object.values(sounds).every((s) => s.peak > 0.3 && s.peak <= 1), 'Alle eingebauten Töne mit deutlichem Pegel, ohne Übersteuerung', JSON.stringify(sounds));
  check(sounds.horn.seconds > sounds['buzzer-low'].seconds * 1.5, 'Endsignal deutlich länger als der Reihenwechsel-Buzzer', `${sounds.horn.seconds} / ${sounds['buzzer-low'].seconds}`);
  check(/^Nächster Wechsel: /.test(await u.text('next-line-change')), 'Nächster Wechsel angezeigt', await u.text('next-line-change'));
  await u.js(`(() => { const f = document.querySelector('[data-testid="remaining-field"]'); f.focus(); f.value = '23:02'; })()`);
  await u.key('Enter');
  check(await u.text('next-line-change') === 'Nächster Wechsel: 23:00 (in 0:02)', 'Absolute Korrektur, Marke 23:00 offen', await u.text('next-line-change'));
  const flashesBefore = Number(await u.js("document.querySelector('[data-testid=\"signal-flash\"]').dataset.count"));
  await u.key('Space');
  await wait(2600);
  const flash = await u.js("(() => { const f = document.querySelector('[data-testid=\"signal-flash\"]'); return { count: Number(f.dataset.count), kind: f.dataset.kind }; })()");
  check(flash.count === flashesBefore + 1 && flash.kind === 'lineChange', 'Reihenwechsel-Buzzer bei 23:00 mit optischem Doppel', JSON.stringify(flash));
  check(/^Nächster Wechsel: 22:00 /.test(await u.text('next-line-change')), 'Danach nächster Wechsel 22:00', await u.text('next-line-change'));
  await u.key('Space');
  check(await u.text('status-label') === 'Pausiert', 'Spiel wieder pausiert', await u.text('status-label'));
  check(!(await u.js("Boolean(document.querySelector('[data-banner-id=\"audio-suspended\"]'))")), 'Audio-Kontext aktiv (kein Ton-blockiert-Banner)');

  // Einstellungen: Signale, Testton.
  await u.click('open-settings');
  await wait(150);
  check(await u.visible('settings-view'), 'Einstellungen geöffnet');
  check(await u.js("document.querySelector('[data-testid=\"settings-view\"] [data-testid=\"control-bar\"]').checkVisibility()"), 'Steuerleiste auch in den Einstellungen');
  check(await u.js("document.querySelector('[data-testid=\"sound-lineChange\"]').value") === 'buzzer-low', 'Standardton Reihenwechsel: Hupe tief');
  check(await u.js("document.querySelector('[data-testid=\"sound-end\"]').value") === 'horn', 'Standardton Endsignal: Zweiklang-Horn');
  await u.click('test-end');
  await u.js(`(() => { const f = document.querySelector('[data-testid="signal-volume"]'); f.value = '55'; f.dispatchEvent(new Event('change')); })()`);
  await wait(150);
  await u.click('settings-back');
  await wait(150);
  check(await u.visible('main-view'), 'Zurück zur Hauptansicht');

  // Wiederherstellung (9.1): laufendes Spiel, dann Neuladen der Oberfläche wie nach einem Absturz.
  await u.key('Space');
  check(await u.text('status-label') === 'Läuft', 'Spiel läuft vor dem Neuladen', await u.text('status-label'));
  await wait(1300); // mindestens eine Sekundenspeicherung
  const beforeReload = toSeconds(await u.text('main-time'));
  await u.js('window.__vorNeuladen = true');
  contents.reload();
  const reloaded = await poll(
    () => u.js("!window.__vorNeuladen && document.body.dataset.ready === 'true'").catch(() => false),
    Boolean,
  );
  check(reloaded, 'Oberfläche nach dem Neuladen bereit');
  await u.waitForText('block-name', 'Spiel 1');
  check(await u.text('block-name') === 'Spiel 1', 'Aktiver Block wiederhergestellt', await u.text('block-name'));
  check(await u.text('status-label') === 'Pausiert', 'Zuvor laufender Timer als pausiert wiederhergestellt', await u.text('status-label'));
  const restoredSeconds = toSeconds(await u.text('main-time'));
  check(restoredSeconds >= beforeReload - 2 && restoredSeconds <= beforeReload + 2, 'Restzeit aus dem gespeicherten Stand', `${restoredSeconds} / ${beforeReload}`);
  check(!(await u.dialogOpen()), 'Stand von heute: keine Rückfrage');
  check(/^Unterbrechung: \d+:\d{2} \(Programm war geschlossen\) – Spieltimer pausiert/.test(await u.text('interruption-text')), 'Dauer der Unterbrechung mit Hinweis zum Ablauf', await u.text('interruption-text'));
  const signalSettings = await u.js("window.tmBridge.settings.get('signals')");
  check(signalSettings.ok && signalSettings.value?.volume === 0.55, 'Lautstärke der Signale in SQLite gespeichert (Geräteeinstellung)', JSON.stringify(signalSettings));
  await u.click('open-settings');
  await wait(150);
  const volume = await u.js("document.querySelector('[data-testid=\"signal-volume\"]').value");
  check(volume === '55', 'Lautstärke nach dem Neuladen in den Einstellungen angezeigt', volume);
  await u.click('settings-back');
  await wait(150);
  await u.click('interruption-dismiss');
  await wait(100);
  check(!(await u.visible('interruption')), 'Hinweis zur Unterbrechung schließbar');
  contents.focus();

  // Plankorrektur (8.3): Editor mit fester Steuerleiste, gesperrter Block, Übernehmen.
  await u.click('correct-plan');
  await wait(200);
  check(await u.visible('editor') && await u.visible('control-bar'), 'Plankorrektur mit fester Steuerleiste');
  check(/gesperrt/.test(await u.text('editor-row-1')), 'Aktives Spiel in der Korrektur gesperrt', await u.text('editor-row-1'));
  await u.key('Space');
  check(await u.text('bar-primary') === 'Pause', 'Leertaste wirkt auch im Editor', await u.text('bar-primary'));
  await u.key('Space');
  await u.js(`(() => { const f = document.querySelector('[data-testid="row-name-7"]'); f.value = 'Siegerehrung'; f.dispatchEvent(new Event('change')); })()`);
  await u.click('editor-apply');
  await wait(150);
  await u.click('dialog-keep');
  await wait(200);
  check(!(await u.visible('editor')) && /Siegerehrung/.test(await u.text('block-7')), 'Korrektur ins laufende Turnier übernommen', await u.text('block-7'));

  // Turnier beenden mit Speicher-Rückfrage: Korrektur landet in der Plandatei.
  await u.click('end-tournament');
  await wait(150);
  await u.click('dialog-confirm');
  await wait(150);
  check(await u.dialogOpen() && await u.focusedTestid() === 'dialog-cancel', 'Speicher-Rückfrage, Fokus auf „Abbrechen“ (10.1)');
  await u.click('dialog-save');
  await wait(300);
  check(await u.visible('plan-picker'), 'Turnier beendet, Planauswahl sichtbar');
  const saved = await u.js("window.tmBridge.plans.read('smoke')");
  check(saved.ok && saved.value.blocks[7].name === 'Siegerehrung', 'Korrektur in Plandatei gespeichert', JSON.stringify(saved).slice(0, 80));
  check(saved.ok && saved.value.plannedStart === smokePlan.plannedStart, 'Datum der Plandatei unverändert', saved.value?.plannedStart);

  // Planeditor: neuen Plan anlegen und speichern.
  await u.click('new-plan');
  await wait(150);
  await u.click('add-game');
  await u.click('editor-save');
  await wait(300);
  await u.click('editor-close');
  await wait(300);
  check(/Neues Turnier/.test(await u.text('plan-list')), 'Neuer Plan im Editor angelegt und gespeichert', await u.text('plan-list'));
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
  check(page.bridge === 'object' && page.bridgeKeys.join() === 'system,plans,runtime,settings,media', 'Preload-Brücke tmBridge mit Themen system, plans, runtime, settings und media', page.bridgeKeys.join());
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
