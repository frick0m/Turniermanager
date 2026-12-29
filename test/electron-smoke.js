// Electron-Smoke-Test (Spezifikation 11): startet die echte Anwendung und prüft
// Sicherheitsvorgaben, Laden über app://, Preload-Brücke, Takt und node:sqlite.
// Aufruf: npm run test:smoke  (Exit-Code 0 = bestanden)

import { app, Menu } from 'electron';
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

// Unter Windows stellt Chromium das Rendern (requestAnimationFrame) ein, solange
// das Fenster verdeckt ist. Der Test soll auch hinter anderen Fenstern laufen.
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');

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

/** Kurzer, leiser Sinuston als WAV (8 kHz, 16 bit, mono) – Musik ohne Fremdmaterial. */
function sineWav(seconds) {
  const rate = 8000;
  const samples = rate * seconds;
  const buffer = Buffer.alloc(44 + samples * 2);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + samples * 2, 4);
  buffer.write('WAVEfmt ', 8);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(rate, 24);
  buffer.writeUInt32LE(rate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i += 1) buffer.writeInt16LE(Math.round(Math.sin((2 * Math.PI * 440 * i) / rate) * 2000), 44 + i * 2);
  return buffer;
}

/** Datei mit ID3v2.3-Tag und Füllbytes ohne abspielbaren Ton. */
function taggedMp3({ artist, title }) {
  const frame = (id, text) => {
    const content = Buffer.from(`\0${text}`, 'latin1');
    const header = Buffer.alloc(10);
    header.write(id, 0, 'latin1');
    header.writeUInt32BE(content.length, 4);
    return Buffer.concat([header, content]);
  };
  const frames = Buffer.concat([frame('TPE1', artist), frame('TIT2', title)]);
  // Größe mit 7 Nutzbits je Byte; hier immer unter 128 Bytes.
  return Buffer.concat([Buffer.from([0x49, 0x44, 0x33, 3, 0, 0, 0, 0, 0, frames.length]), frames, Buffer.alloc(256)]);
}

// Musikordner (7.1) wie nach einer früheren Auswahl: Pfad steht nur im Hauptprozess.
/** So breit muss ein Titel in der Playlist mindestens sein, damit er lesbar bleibt. */
const MIN_TITLE_WIDTH_PX = 200;
/** So breit bleibt die große Taste der Steuerleiste mindestens (12rem). */
const MIN_BAR_PRIMARY_PX = 216;
const musicDir = path.join(userData, 'musik-test');
mkdirSync(musicDir);
writeFileSync(path.join(musicDir, 'Pausenmusik.wav'), sineWav(30));
// Nur die ID3-Tags zählen; abgespielt wird diese Datei nicht. Sie steht in der Liste hinter „Pausenmusik“.
writeFileSync(path.join(musicDir, 'Titel mit Tag.mp3'), taggedMp3({ artist: 'Testinterpret', title: 'Testtitel' }));
writeFileSync(path.join(userData, 'musikordner.json'), JSON.stringify({ path: musicDir }));

// Eigenes Logo (10.2) wie nach dem Kopieren ins App-Datenverzeichnis; die Einstellung setzt der Ablauf.
const SMOKE_LOGO_ID = 'logo-smoke.svg';
mkdirSync(path.join(userData, 'dateien'));
writeFileSync(path.join(userData, 'dateien', SMOKE_LOGO_ID),
  '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="40"><rect width="80" height="40" fill="#3d8bfd"/></svg>');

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

/**
 * Sichtbare Bedienelemente kleiner als 64 × 64 px (10: Trefferfläche). Ein
 * Kontrollkästchen zählt mit seiner Beschriftung (label.check) als Trefferfläche.
 * @returns {Promise<string[]>} Beschreibung der zu kleinen Elemente
 */
function smallControls(u) {
  return u.js(`(() => {
    const MIN = 64 - 0.5;
    const nodes = [...document.querySelectorAll('button, select, input, [role="button"]')]
      .map((node) => (node.type === 'checkbox' || node.type === 'radio' ? node.closest('label') ?? node : node))
      .filter((node) => node.checkVisibility() && !node.closest('dialog'));
    return [...new Set(nodes)]
      .filter((node) => { const r = node.getBoundingClientRect(); return r.width < MIN || r.height < MIN; })
      .map((node) => { const r = node.getBoundingClientRect(); return (node.dataset.testid ?? node.className ?? node.tagName) + ' ' + Math.round(r.width) + '×' + Math.round(r.height); });
  })()`);
}

/** Große Taste: ≥ 25 % der Fensterbreite und ≥ 120 px hoch (10). */
function primarySize(u) {
  return u.js(`(() => {
    const r = document.querySelector('[data-testid="primary"]').getBoundingClientRect();
    const overflow = document.documentElement.scrollWidth - window.innerWidth;
    // Bei Überlauf die äußersten zu breiten Elemente nennen (Diagnose).
    const wide = overflow <= 0 ? [] : [...document.querySelectorAll('body *')]
      .filter((node) => node.checkVisibility() && node.getBoundingClientRect().right > window.innerWidth + 0.5)
      .filter((node) => !node.parentElement || node.parentElement.getBoundingClientRect().right <= window.innerWidth + 0.5)
      .map((node) => node.dataset.testid ?? node.className ?? node.tagName);
    return { share: r.width / window.innerWidth, height: r.height, overflow, wide };
  })()`);
}

/** Ziffernhöhe der Hauptzeit im Verhältnis zur Fensterhöhe (10: ≥ 20 %). */
function digitShare(u) {
  return u.js(`(() => {
    const el = document.querySelector('[data-testid="main-time"]');
    const canvas = document.createElement('canvas').getContext('2d');
    const style = getComputedStyle(el);
    canvas.font = style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily;
    const m = canvas.measureText('0123456789');
    return (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) / window.innerHeight;
  })()`);
}

/**
 * Überschneidung der Ziffern der Hauptzeit mit der großen Taste in px (0 = keine), dazu der Anpassungsfaktor.
 * Waagrecht zählt der Text, senkrecht die Zeile (0,85 em, enthält die Ziffern ganz): Der Kasten
 * des Textes selbst ist wegen der Ober- und Unterlängen der Schrift viel höher als die Ziffern.
 */
function timeOverlap(u) {
  return u.js(`(() => {
    const time = document.querySelector('[data-testid="main-time"]');
    const range = document.createRange();
    range.selectNodeContents(time);
    const t = range.getBoundingClientRect();
    const p = document.querySelector('[data-testid="primary"]').getBoundingClientRect();
    const x = Math.min(t.right, p.right) - Math.max(t.left, p.left);
    const line = time.getBoundingClientRect();
    const y = Math.min(line.bottom, p.bottom) - Math.max(line.top, p.top);
    return { overlap: x > 0.5 && y > 0.5 ? Math.round(Math.min(x, y)) : 0, fit: time.dataset.fit, font: getComputedStyle(time).fontFamily.split(',')[0] };
  })()`);
}

/**
 * 16:9 ohne Scrollen: Überhang der Seite und der Hauptspalte in px, ob der
 * Ablauf für sich scrollt und ob der aktive Block darin sichtbar ist.
 */
function layoutFit(u) {
  return u.js(`(() => {
    const main = document.querySelector('[data-testid="main-view"]');
    const list = document.querySelector('[data-testid="block-list"]');
    const listRect = list.getBoundingClientRect();
    const activeRect = list.querySelector('[aria-current="step"]')?.getBoundingClientRect();
    return {
      size: innerWidth + '×' + innerHeight,
      page: document.documentElement.scrollHeight - innerHeight,
      main: main.scrollHeight - main.clientHeight,
      listScrolls: getComputedStyle(list).overflowY === 'auto' && list.scrollHeight > list.clientHeight,
      activeVisible: Boolean(activeRect) && activeRect.top >= listRect.top - 0.5 && activeRect.bottom <= listRect.bottom + 0.5,
    };
  })()`);
}

/** Kopfzeile: Anzahl der Knopfzeilen und Überlauf, auch mit überlangem Turniernamen (Text wird danach zurückgesetzt). */
function headerRows(u, name = null) {
  return u.js(`(() => {
    const header = document.querySelector('.app-header');
    const label = header.querySelector('[data-testid="tournament-name"]');
    const previous = label.textContent;
    const name = ${JSON.stringify(name)};
    if (name !== null) label.textContent = name;
    const tops = [...header.children].filter((node) => node.checkVisibility() && node.tagName === 'BUTTON')
      .map((node) => Math.round(node.getBoundingClientRect().top));
    const result = {
      width: innerWidth, rows: new Set(tops).size, height: Math.round(header.getBoundingClientRect().height),
      overflow: header.scrollWidth - header.clientWidth, name: Math.round(label.getBoundingClientRect().width),
    };
    label.textContent = previous;
    return result;
  })()`);
}

/** Fenstergröße nachbilden (Geräte-Emulation); `null` = zurück zum echten Fenster. */
async function emulate(contents, size) {
  if (size) {
    const [width, height] = size;
    contents.enableDeviceEmulation({
      screenPosition: 'desktop', screenSize: { width, height }, viewSize: { width, height }, deviceScaleFactor: 1, scale: 1,
    });
  } else {
    contents.disableDeviceEmulation();
  }
  await wait(300);
}

/** Breite des Titels in der Playlist mit langem Namen und längstem Status; danach steht der alte Text wieder da. */
function playlistRowFit(u) {
  return u.js(`(() => {
    const row = document.querySelector('[data-testid="playlist-0"]');
    const label = row.querySelector('.music-row-label');
    const meta = row.querySelector('.music-row-meta');
    const previous = [label.textContent, meta.textContent];
    label.textContent = '08. Beispielinterpret - Ein ziemlich langer Titel';
    meta.textContent = '1:02:58 · gespielt · fehlt im Musikordner';
    const result = {
      window: innerWidth + '×' + innerHeight, label: Math.round(label.getBoundingClientRect().width),
      height: Math.round(row.getBoundingClientRect().height), overflow: row.scrollWidth - row.clientWidth,
      page: document.documentElement.scrollWidth - innerWidth,
      buttonRows: new Set([...document.querySelectorAll('.music-button')].map((node) => Math.round(node.getBoundingClientRect().top))).size,
    };
    [label.textContent, meta.textContent] = previous;
    return result;
  })()`);
}

/** Überlauf im ersten Eintrag des Ablaufs mit langem Status und Breite von „WECHSEL“; Texte werden zurückgesetzt. */
function tightTextFit(u) {
  return u.js(`(() => {
    const entry = document.querySelector('[data-testid="block-0"]');
    const details = entry.querySelector('.block-details');
    const status = entry.querySelector('.block-status');
    const flash = document.querySelector('.signal-flash-label');
    const previous = [details.textContent, status.textContent, flash.textContent, entry.dataset.status];
    details.textContent = '15 min · Penaltyblock';
    status.textContent = 'unterbrochen (23:45) · überfällig';
    flash.textContent = 'WECHSEL';
    entry.dataset.status = 'interrupted';
    const result = {
      list: Math.max(details.scrollWidth - details.clientWidth, status.scrollWidth - status.clientWidth),
      flash: Math.round(flash.getBoundingClientRect().width), width: innerWidth,
    };
    [details.textContent, status.textContent, flash.textContent, entry.dataset.status] = previous;
    return result;
  })()`);
}

/** Sichtbare Steuerleiste mit langem Blocknamen und „Rückgängig“; danach steht der alte Stand wieder da. */
function controlBarFit(u) {
  return u.js(`(() => {
    const bar = [...document.querySelectorAll('.control-bar')].find((node) => node.checkVisibility());
    const name = bar.querySelector('.bar-block');
    const undo = bar.querySelector('.bar-undo');
    const primary = bar.querySelector('.bar-primary');
    const previous = [name.textContent, undo.textContent, undo.hidden];
    name.textContent = 'Halbfinale 2: Mannschaft Blau gegen Mannschaft Rot (Feld A)';
    undo.textContent = 'Rückgängig (10 s)';
    undo.hidden = false;
    const result = {
      width: innerWidth, primary: Math.round(primary.getBoundingClientRect().width), text: primary.scrollWidth - primary.clientWidth,
      right: Math.round(Math.max(...[...bar.children].map((node) => node.getBoundingClientRect().right))),
      height: Math.round(bar.getBoundingClientRect().height),
      space: parseFloat(getComputedStyle(bar.parentElement).paddingBottom),
    };
    [name.textContent, undo.textContent, undo.hidden] = previous;
    return result;
  })()`);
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

  // Musik (7): ohne Turnier erlaubt; Playlist in der Ansicht „Musik“ zusammenstellen.
  check(await poll(() => u.visible('music-panel'), Boolean, { attempts: 30 }), 'Musiksteuerung ohne Turnier sichtbar');
  check(await u.text('music-status') === 'aus', 'Musik startet nicht automatisch', await u.text('music-status'));
  await u.click('open-music');
  await wait(150);
  check(await u.visible('music-view'), 'Ansicht „Musik“ geöffnet');
  const folderList = await poll(() => u.text('music-folder-list'), (t) => /Pausenmusik/.test(t ?? ''), { attempts: 30 });
  check(/Pausenmusik/.test(folderList ?? ''), 'Titel des Musikordners gelistet (gespeicherter Ordner)', String(folderList));
  await u.click('music-add-all');
  await wait(100);
  check(/Pausenmusik/.test(await u.text('playlist-0') ?? ''), '„Alle hinzufügen“ füllt die Playlist', await u.text('playlist-0'));
  const taggedRow = await poll(() => u.text('playlist-1'), (t) => /Testinterpret – Testtitel/.test(t ?? ''), { attempts: 30 });
  check(/Testinterpret – Testtitel/.test(taggedRow ?? ''), 'Playlist zeigt Interpret und Titel aus dem ID3-Tag (7.2)', String(taggedRow));
  const smallInMusic = await smallControls(u);
  check(smallInMusic.length === 0, 'Ansicht „Musik“: alle Bedienelemente mindestens 64 × 64 px (10)', smallInMusic.join(', '));
  // Der Titel bleibt neben den Tasten lesbar (Tablet, Laptop, Smartphone, hochkant).
  const playlistRows = [];
  const smallInMusicSizes = [];
  for (const size of [[1280, 800], [1280, 720], [1560, 720], [800, 1280]]) {
    await emulate(contents, size);
    playlistRows.push(await playlistRowFit(u));
    smallInMusicSizes.push(...await smallControls(u));
  }
  await emulate(contents, null);
  check(playlistRows.every((run) => run.label >= MIN_TITLE_WIDTH_PX && run.overflow <= 0 && run.page <= 0 && run.buttonRows === 1) && smallInMusicSizes.length === 0,
    `Playlist: Titel auch mit langem Status mindestens ${MIN_TITLE_WIDTH_PX} px breit, Tasten weiter 64 × 64 px, Musiktasten in einer Reihe`,
    JSON.stringify({ playlistRows, smallInMusicSizes }));
  await u.click('music-back');
  await wait(100);
  await u.click('music-play');
  const musicTime = await poll(() => u.js("document.querySelector('.music-time')?.textContent ?? ''"), (t) => /^0:0[1-9] \/ 0:30$/.test(t), { attempts: 40 });
  check(/^0:0[1-9] \/ 0:30$/.test(musicTime), 'Musik spielt über app://local/music/ und den Audio-Kontext', musicTime);
  check(await u.text('music-status') === 'läuft', 'Musikstatus „läuft“', await u.text('music-status'));
  const icons = await u.js(`[...document.querySelectorAll('.music-button')].map((b) => {
    const shape = getComputedStyle(b, '::before');
    return b.textContent === '' && b.title && parseFloat(shape.width) >= 16 && shape.clipPath !== 'none' ? b.dataset.icon : 'fehlt';
  }).join(' ')`);
  check(icons === 'previous pause stop next', 'Musiktasten zeigen gezeichnete Symbole, „Pause“ während der Wiedergabe', icons);
  const trackUrl = await u.js("window.tmBridge.media.getTrackUrl('Pausenmusik.wav')");
  const outside = await u.js("fetch('app://local/music/..%2Fturniermanager.sqlite').then((r) => r.status, () => 'blockiert')");
  check(trackUrl.ok && outside !== 200, 'Musik nur aus dem gewählten Ordner', `${JSON.stringify(trackUrl)} / ${outside}`);

  // Plan für morgen: Datumsprüfung, „unverändert laden“ → Einstieg beim ersten Block.
  await u.click('load-smoke');
  await wait(200);
  check(await u.dialogOpen() && /anderen Tag/.test(await u.js("document.querySelector('dialog[open] h2').textContent")), 'Datumsprüfung fragt bei Plan von einem anderen Tag');
  await u.click('dialog-keep');
  check(await u.waitForText('block-name', 'Vorbereitung') === 'Vorbereitung', 'Plan geladen, Einstieg vor Turnierstart: erster Block');

  // Einsatz-Checkliste (10.3): beim Laden angeboten, nicht modal, je Plattform.
  const checklistItems = await poll(() => u.js("document.querySelectorAll('[data-testid=\"checklist-items\"] input').length"), (n) => n > 0, { attempts: 30 });
  check(checklistItems === 7 && await u.visible('checklist-desktop') && !(await u.visible('checklist-android')) && !(await u.dialogOpen()),
    'Checkliste beim Laden angeboten (nicht modal, Windows-Punkt statt Android)', String(checklistItems));
  const sideWidth = await u.js(`(() => {
    const side = document.querySelector('.side-column');
    const tops = [...side.querySelectorAll('.music-buttons button')].filter((node) => node.checkVisibility()).map((node) => Math.round(node.getBoundingClientRect().top));
    return { size: innerWidth + '×' + innerHeight, overflow: side.scrollWidth - side.clientWidth, scrolls: side.scrollHeight > side.clientHeight, buttonRows: new Set(tops).size };
  })()`);
  check(sideWidth.overflow <= 0 && sideWidth.scrolls && sideWidth.buttonRows === 1,
    'Rechte Spalte mit offener Checkliste und Musiksteuerung: kein waagrechtes Scrollen, Musikknöpfe in einer Zeile', JSON.stringify(sideWidth));
  await u.click('checklist-power');
  await wait(100);
  await u.click('checklist-toggle');
  await wait(100);
  check(await u.text('checklist-toggle') === 'Einsatz-Checkliste · 1/7' && !(await u.visible('checklist-items')), 'Checkliste abhaken und einklappen',
    `${await u.text('checklist-toggle')} – gespeichert: ${JSON.stringify(await u.js("window.tmBridge.settings.get('checklist')"))}`);
  check((await u.text('primary'))?.startsWith('Weiter zu: Spiel 1'), 'Große Taste im Uhrzeitblock: „Weiter zu …“', await u.text('primary'));
  check(/^\d+:\d{2}:\d{2}$/.test(await u.text('main-time')), 'Countdown im Uhrzeitblock ab 60 min als H:MM:SS', await u.text('main-time'));
  const longTime = await u.js(`(() => {
    const time = document.querySelector('[data-testid="main-time"]');
    const range = document.createRange();
    range.selectNodeContents(time);
    return { text: time.textContent, beyond: range.getBoundingClientRect().right - document.querySelector('[data-testid="main-view"]').getBoundingClientRect().right };
  })()`);
  check(longTime.beyond <= 0, 'Lange Hauptzeit (H:MM:SS) passt in die Breite der Hauptansicht', JSON.stringify(longTime));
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
  const lockedStatus = await poll(() => u.text('music-status'), (t) => t === 'gesperrt', { attempts: 40 });
  check(lockedStatus === 'gesperrt', 'Spielblock blendet die Musik aus und stoppt sie (7.3)', lockedStatus);
  check(await u.visible('music-collapse') && !(await u.visible('music-play')), 'Musiksteuerung im Spielblock neben dem Ablauf eingeklappt');
  await u.click('music-collapse');
  await wait(100);
  check(await u.visible('music-play'), 'Eingeklappte Musiksteuerung lässt sich aufklappen');
  await u.click('music-play');
  await wait(100);
  check(/Musik nur in Pausenblöcken/.test(await u.text('hint')), 'Musik im Spielblock gesperrt: optischer Hinweis', await u.text('hint'));
  await u.click('music-collapse');
  await wait(100);
  const digits = await digitShare(u);
  check(digits >= 0.2, 'Hauptzeit: Ziffernhöhe mindestens 20 % der Fensterhöhe (10)', digits.toFixed(3));
  const smallInGame = await smallControls(u);
  check(smallInGame.length === 0, 'Spielblock: alle Bedienelemente mindestens 64 × 64 px (10)', smallInGame.join(', '));
  const primaryLandscape = await primarySize(u);
  check(primaryLandscape.share >= 0.25 && primaryLandscape.height >= 120 && primaryLandscape.overflow <= 0,
    'Große Taste ≥ 25 % breit und ≥ 120 px hoch, kein waagrechtes Scrollen (10)', JSON.stringify(primaryLandscape));
  // 16:9 (10: ab 1280 × 720): Die Seite scrollt nie; der Ablauf scrollt für sich.
  // Bei Full HD passt die Hauptspalte vor dem Anpfiff ganz; bei 1280 × 720 darf sie dann für sich scrollen.
  await emulate(contents, [1920, 1080]);
  const fullHd = { fit: await layoutFit(u), digits: await digitShare(u), primary: await primarySize(u) };
  check(fullHd.fit.page <= 0 && fullHd.fit.main <= 0 && fullHd.digits >= 0.2 && fullHd.primary.share >= 0.25 && fullHd.primary.height >= 120,
    '1920 × 1080 vor dem Anpfiff: alles sichtbar ohne Scrollen, Mindestgrößen erfüllt', JSON.stringify(fullHd));
  await emulate(contents, [1280, 720]);
  const small = { fit: await layoutFit(u), digits: await digitShare(u), primary: await primarySize(u), controls: await smallControls(u) };
  check(small.fit.page <= 0 && small.fit.listScrolls && small.fit.activeVisible && small.digits >= 0.2
    && small.primary.share >= 0.25 && small.primary.height >= 120 && small.primary.overflow <= 0 && small.controls.length === 0,
  '1280 × 720: Seite scrollt nicht, Ablauf scrollt für sich mit sichtbarem aktivem Block, Mindestgrößen erfüllt', JSON.stringify(small));
  // Smartphone unter Android (10): verkleinerte Darstellung, logisch z. B. 1560 × 720 (capacitorViewport.js).
  await emulate(contents, [1560, 720]);
  const phone = { fit: await layoutFit(u), digits: await digitShare(u), primary: await primarySize(u), controls: await smallControls(u) };
  check(phone.fit.page <= 0 && phone.fit.activeVisible && phone.digits >= 0.2
    && phone.primary.share >= 0.25 && phone.primary.height >= 120 && phone.primary.overflow <= 0 && phone.controls.length === 0,
  '1560 × 720 (Smartphone, verkleinert): Seite scrollt nicht, Mindestgrößen in logischen Pixeln erfüllt', JSON.stringify(phone));
  // Tablet im Hochformat (10): 10 Zoll, 800 × 1280.
  await emulate(contents, [800, 1280]);
  const portrait = await u.js("({ portrait: matchMedia('(orientation: portrait)').matches, width: innerWidth })");
  const primaryPortrait = await primarySize(u);
  const smallPortrait = await smallControls(u);
  check(portrait.portrait && primaryPortrait.share >= 0.25 && primaryPortrait.height >= 120 && primaryPortrait.overflow <= 0 && smallPortrait.length === 0,
    'Tablet im Hochformat: Mindestgrößen erfüllt, kein waagrechtes Scrollen (10)', JSON.stringify({ portrait, primaryPortrait, smallPortrait }));
  // Hauptzeit und große Taste überschneiden sich nie, auch mit einer Schrift mit breiten
  // Ziffern (hier Verdana, die unter Windows vorhanden ist).
  const overlapRuns = [];
  for (const font of [null, 'Verdana']) {
    await u.js(`document.querySelector('[data-testid="main-time"]').style.fontFamily = ${JSON.stringify(font ?? '')}`);
    // 16:10 ist im Querformat der ungünstigste Fall für die Ziffernhöhe.
    for (const size of [[1920, 1080], [1280, 720], [1560, 720], [1280, 800], [1440, 900], [800, 1280]]) {
      await emulate(contents, size);
      overlapRuns.push({ size: size.join('×'), ...(await timeOverlap(u)), digits: Number((await digitShare(u)).toFixed(3)) });
    }
  }
  await u.js(`document.querySelector('[data-testid="main-time"]').style.fontFamily = ''`);
  // 20 % Höhe gelten für die Schrift der App; Verdana ist bewusst extrem breit und prüft nur die Überschneidung.
  check(overlapRuns.every((run) => run.overlap === 0)
    && overlapRuns.filter((run) => run.font !== 'Verdana' && !run.size.startsWith('800')).every((run) => run.digits >= 0.2),
  'Hauptzeit überschneidet die große Taste nie, auch mit breiter Schrift; mit der Schrift der App im Querformat ≥ 20 % hoch', JSON.stringify(overlapRuns));
  await emulate(contents, null);
  // Im echten Standardfenster messen: Nur dort zählt der Platz für die Fensterknöpfe mit.
  const headers = [await headerRows(u), await headerRows(u, 'Sehr langer Turniername '.repeat(8))];
  check(headers.every((run) => run.rows === 1 && run.overflow <= 0 && run.height < 2 * 64),
    'Kopfzeile im Standardfenster einzeilig, auch mit langem Turniernamen', JSON.stringify(headers));

  check(await u.visible('undo'), 'Rückgängig nach Blockwechsel angeboten');

  // Texte im Ablauf überdecken sich auch mit dem längsten Status nicht; „WECHSEL“ passt in die Breite.
  const tightTexts = [];
  for (const size of [[1280, 720], [1560, 720], [800, 1280]]) {
    await emulate(contents, size);
    tightTexts.push(await tightTextFit(u));
  }
  check(tightTexts.every((run) => run.list <= 0 && run.flash <= run.width),
    'Ablauf: Dauer, Typ und langer Status ohne Überdeckung; Aufblinken passt in die Breite', JSON.stringify(tightTexts));
  await emulate(contents, [800, 1280]);
  const portraitDigits = await digitShare(u);
  check(portraitDigits >= 0.13, 'Hochformat: Hauptzeit nutzt die ganze Breite (10)', String(portraitDigits));
  // Steuerleiste mit langem Blocknamen und „Rückgängig“ (8.3).
  await emulate(contents, null);
  await u.click('open-settings');
  const barRuns = [];
  for (const size of [[1280, 720], [1560, 720], [800, 1280]]) {
    await emulate(contents, size);
    barRuns.push(await controlBarFit(u));
  }
  check(barRuns.every((run) => run.primary >= MIN_BAR_PRIMARY_PX && run.right <= run.width && run.text <= 0 && run.height <= run.space),
    'Steuerleiste: große Taste behält ihre Breite, alles im Fenster, Ansicht nicht verdeckt', JSON.stringify(barRuns));
  await emulate(contents, null);
  await u.click('settings-back');
  await wait(100);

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
  await emulate(contents, [1280, 720]);
  const runningSmall = await layoutFit(u);
  check(runningSmall.page <= 0 && runningSmall.main <= 0, '1280 × 720 bei laufendem Spiel: alles sichtbar ohne Scrollen', JSON.stringify(runningSmall));
  await emulate(contents, null);

  await u.key('Space');
  check(await u.text('status-label') === 'Pausiert', 'Leertaste pausiert', await u.text('status-label'));
  const paused = toSeconds(await u.text('main-time'));
  await u.key('Up');
  check(toSeconds(await u.text('main-time')) === paused + 1, 'Pfeil ↑ = +1 s', await u.text('main-time'));
  await u.key('Down', ['shift']);
  check(toSeconds(await u.text('main-time')) === paused - 9, 'Shift+↓ = −10 s', await u.text('main-time'));
  await u.key('S');
  check(/Sync nur bei laufendem Spiel/.test(await u.text('hint')), 'S bei pausiertem Spiel zeigt Hinweis', await u.text('hint'));
  await u.js("document.querySelector('[data-testid=\"hint\"]').textContent = ''");
  await u.key('S', ['shift']);
  check(/Sync nur bei laufendem Spiel/.test(await u.text('hint')) && toSeconds(await u.text('main-time')) === paused - 9,
    'Shift+S (Sync ▲) bei pausiertem Spiel zeigt Hinweis, ändert nichts', await u.text('hint'));
  check(await u.visible('sync') && await u.visible('sync-up') && (await u.text('sync')) === 'Sync ▼',
    'Sync ▼ und ▲ im Spielblock sichtbar (5.3)', await u.text('sync'));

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
  // Bei Fehlschlag Dialog, Fokus und Banner nennen (ein einzelner Ausreißer war nicht reproduzierbar).
  check(await u.text('status-label') === 'Pausiert', 'Spiel wieder pausiert', `${await u.text('status-label')} – Zustand: ${await u.js("JSON.stringify({ dialog: document.querySelector('dialog[open]')?.textContent, active: document.activeElement?.outerHTML.slice(0, 120), view: document.getElementById('app').dataset.view, banners: document.querySelector('.banners').textContent })")}`);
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

  // Signal-Vorlauf und Latenztest (Doc/Teil5.md, Paket 5); das Spiel ist pausiert.
  const leadText = () => u.text('lead-value');
  check(await leadText() === '0 ms' && !(await u.visible('latency-panel')), 'Signal-Vorlauf standardmäßig 0 ms (E12)', await leadText());
  await u.click('lead-10');
  await wait(150);
  check(await leadText() === '10 ms', 'Vorlauf +10 ms außerhalb des Tests sofort übernommen', await leadText());
  await u.click('latency-start');
  const latencyRunning = await poll(() => u.visible('latency-panel'), Boolean, { attempts: 30 });
  await u.click('lead-50');
  await wait(100);
  check(latencyRunning && await leadText() === '60 ms (nicht übernommen)', 'Latenztest läuft, Änderung gilt nur vorläufig (T5)', await leadText());
  const beats = await poll(() => u.js("Number(document.querySelector('[data-testid=\"latency-blink\"]').dataset.count)"), (n) => n >= 1, { attempts: 30 });
  check(beats >= 1, 'Latenztest blinkt im Takt (E10)', String(beats));
  const smallInLatency = await smallControls(u);
  check(smallInLatency.length === 0, 'Latenztest: alle Bedienelemente mindestens 64 × 64 px (10)', smallInLatency.join(', '));
  await u.click('latency-cancel');
  await wait(150);
  check(await leadText() === '10 ms' && !(await u.visible('latency-panel')), '„Abbrechen“ stellt den alten Vorlauf wieder her (T5)', await leadText());
  await u.click('latency-start');
  await poll(() => u.visible('latency-panel'), Boolean, { attempts: 30 });
  await u.click('lead-50');
  await u.click('latency-apply');
  await wait(150);
  const leadSaved = await u.js("window.tmBridge.settings.get('signals')");
  check(await leadText() === '60 ms' && leadSaved.value?.leadMs === 60, '„Übernehmen“ speichert den Vorlauf (T5)', JSON.stringify(leadSaved.value?.leadMs));
  await u.click('lead--50');
  await u.click('lead--10');
  await wait(150);
  check(await leadText() === '0 ms', 'Vorlauf zurück auf 0 ms', await leadText());
  await u.key('Space'); // Spiel läuft (feste Taste wirkt auch in den Einstellungen)
  await u.click('latency-start');
  await wait(150);
  check(!(await u.visible('latency-panel')) && /kein Spiel läuft/.test(await u.text('hint') ?? ''), 'Latenztest nicht startbar bei laufendem Spiel (T4)', await u.text('hint'));
  await u.key('Space'); // wieder pausiert

  check(/^Version \d+\.\d+\.\d+ · Plattform electron$/.test(await u.text('about-version')), 'Version unter „Über“ angezeigt (11.3)', await u.text('about-version'));
  // Nur vorhanden, nicht klicken: Der Knopf öffnet ein Explorer-Fenster.
  check(await u.visible('open-log-folder'), 'Knopf „Protokollordner öffnen“ unter „Über“');
  await u.click('show-licenses');
  await wait(300);
  check(/SQLCipher[\s\S]*Apache License/.test(await u.text('licenses') ?? ''), 'Lizenzen fremder Bausteine unter „Über“ (11.3)');
  await u.click('dialog-cancel');
  await wait(100);
  const smallInSettings = await smallControls(u);
  check(smallInSettings.length === 0, 'Einstellungen: alle Bedienelemente mindestens 64 × 64 px (10)', smallInSettings.join(', '));
  check(!(await u.visible('app-logo')) && await u.text('settings-logo-name') === 'kein eigenes Logo', 'Ohne eigenes Logo nur der Titel in der Kopfzeile (10.2)');
  await u.js(`window.tmBridge.settings.set('logo', { fileId: '${SMOKE_LOGO_ID}', name: 'verein.svg' })`);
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
  check(await u.text('checklist-toggle') === 'Einsatz-Checkliste · 1/7' && !(await u.visible('checklist-items')),
    'Wiederhergestelltes Turnier behält den Haken-Stand der Checkliste, ohne sie erneut aufzuklappen', await u.text('checklist-toggle'));
  check(/^Unterbrechung: \d+:\d{2} \(Programm war geschlossen\) – Spieltimer pausiert/.test(await u.text('interruption-text')), 'Dauer der Unterbrechung mit Hinweis zum Ablauf', await u.text('interruption-text'));
  const signalSettings = await u.js("window.tmBridge.settings.get('signals')");
  check(signalSettings.ok && signalSettings.value?.volume === 0.55, 'Lautstärke der Signale in SQLite gespeichert (Geräteeinstellung)', JSON.stringify(signalSettings));
  const musicSettings = await u.js("window.tmBridge.settings.get('music')");
  check(musicSettings.ok && musicSettings.value?.tracks?.[0]?.name === 'Pausenmusik.wav' && musicSettings.value.round.played.includes('Pausenmusik.wav'),
    'Playlist mit Wiedergabeposition gespeichert (Geräteeinstellung)', JSON.stringify(musicSettings).slice(0, 160));
  await u.click('open-settings');
  await wait(150);
  const volume = await u.js("document.querySelector('[data-testid=\"signal-volume\"]').value");
  check(volume === '55', 'Lautstärke nach dem Neuladen in den Einstellungen angezeigt', volume);
  const logoShown = await poll(
    () => u.js("(() => { const img = document.querySelector('[data-testid=\"app-logo\"]'); return img.checkVisibility() && img.complete && img.naturalWidth > 0; })()"),
    Boolean,
    { attempts: 30 },
  );
  check(logoShown && await u.text('settings-logo-name') === 'verein.svg', 'Eigenes Logo aus dem App-Datenverzeichnis in der Kopfzeile (10.2)', await u.text('banners'));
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
  const derivedPause = await u.text('row-derived-4');
  check(/^bis 12:30 \(\d+ min\)$/.test(derivedPause ?? '') && !(await u.visible('row-duration-4')),
    'Pause vor fester Uhrzeit: Ende statt Dauerfeld (3.2)', derivedPause);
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
  await wait(100);
  check(await u.visible('row-endsignal-0') && await u.visible('default-endsignal'), 'Endsignal je Spielblock und als Standardwert einstellbar (5.7)');
  await u.click('row-endsignal-0');
  await u.click('editor-save');
  await wait(300);
  await u.click('editor-close');
  await wait(300);
  check(/Neues Turnier/.test(await u.text('plan-list')), 'Neuer Plan im Editor angelegt und gespeichert', await u.text('plan-list'));
  const newPlan = await u.js("window.tmBridge.plans.read('Neues Turnier')");
  check(newPlan.ok && newPlan.value.blocks[0].endSignal === false && newPlan.value.defaultGameEndSignal === true,
    'Abgeschaltetes Endsignal des Spielblocks gespeichert', JSON.stringify(newPlan.value?.blocks?.[0] ?? newPlan).slice(0, 120));
}

// ------------------------------------------------- Teil 5: Berechtigungen und Startdiagnose

/** Berechtigungen gesperrt (Doc/Teil5.md Paket 4): kein Mikrofon, aber die Liste der Audio-Ausgänge. */
async function checkPermissions(contents) {
  const result = await contents.executeJavaScript(`(async () => {
    let microphone;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
      microphone = 'erlaubt';
    } catch (error) {
      microphone = error.name;
    }
    const outputs = (await navigator.mediaDevices.enumerateDevices()).filter((device) => device.kind === 'audiooutput');
    return { microphone, outputIds: outputs.map((device) => device.deviceId) };
  })()`);
  check(result.microphone === 'NotAllowedError', 'Mikrofon ohne Freigabe gesperrt (secure by default)', result.microphone);
  check(result.outputIds.every((id) => id !== ''), 'Audio-Ausgänge mit Kennung sichtbar (Warnung zum Ausgabegerät, 5.8)', result.outputIds.join(', '));
}

/** Startdiagnose und abgelehnte Berechtigung im technischen Protokoll (Doc/Teil5.md Paket 3). */
async function checkStartDiagnostics() {
  const logPath = path.join(userData, 'logs', 'turniermanager.log');
  const readLog = () => {
    try {
      return readFileSync(logPath, 'utf8');
    } catch {
      return '';
    }
  };
  const log = await poll(async () => readLog(), (text) => text.includes('[security] Berechtigung abgelehnt'), { attempts: 30 });
  check(/\[app\] Start, Version \d+\.\d+\.\d+, Electron [\d.]+, Chromium [\d.]+, Node [\d.]+, Entwicklung, System \S+ \S+ \S+/.test(log), 'Protokoll: Start mit Versionen, Art des Builds und System');
  check(/\[app\] Startzeiten ab Prozessstart: App bereit nach \d+ ms, Fenster angelegt nach \d+ ms/.test(log), 'Protokoll: Startzeiten des Hauptprozesses');
  check(/\[app\] Oberfläche bereit nach \d+ ms ab Seitenaufruf/.test(log), 'Protokoll: Oberfläche bereit');
  check(/\[audio\] Audio \w+, \d+ Hz, Basislatenz \S+ ms, Ausgabelatenz/.test(log), 'Protokoll: Kenndaten des Audio-Kontexts', log.match(/\[audio\].*/)?.[0] ?? 'fehlt');
  check(log.includes('[security] Berechtigung abgelehnt: media (audio)'), 'Protokoll: abgelehnte Berechtigung');
}

/** Kein Menü, Kopfzeile als Titelleiste: Ziehfläche, Knöpfe bedienbar, nichts unter den Fensterknöpfen. */
async function checkTitleBar(contents) {
  check(Menu.getApplicationMenu() === null, 'Kein Anwendungsmenü (kein Strg+R, keine Entwicklerwerkzeuge)');
  const bar = await contents.executeJavaScript(`(() => {
    const header = document.querySelector('.app-header');
    const overlay = navigator.windowControlsOverlay;
    const area = overlay?.getTitlebarAreaRect();
    const region = (node) => getComputedStyle(node).getPropertyValue('app-region') || getComputedStyle(node).getPropertyValue('-webkit-app-region');
    const buttons = [...header.querySelectorAll('button')].filter((node) => node.checkVisibility());
    const covered = !area ? ['kein Overlay'] : buttons
      .filter((node) => { const r = node.getBoundingClientRect(); return r.top < area.y + area.height && r.right > area.x + area.width + 0.5; })
      .map((node) => node.dataset.testid);
    return {
      overlay: Boolean(overlay?.visible),
      header: region(header),
      buttons: [...new Set(buttons.map(region))].join(),
      covered,
    };
  })()`);
  check(bar.overlay, 'Fensterknöpfe als Overlay über der Kopfzeile (kein Fensterrahmen)');
  check(bar.header === 'drag' && bar.buttons === 'no-drag', 'Kopfzeile zieht das Fenster, ihre Knöpfe bleiben bedienbar', JSON.stringify(bar));
  check(bar.covered.length === 0, 'Kein Knopf der Kopfzeile unter den Fensterknöpfen', bar.covered.join(', '));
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
  await checkTitleBar(contents);

  await runUiFlow(contents);

  try {
    await contents.executeJavaScript('window.tmBridge.system.setKeepAwake(true).then(() => window.tmBridge.system.setKeepAwake(false))');
    check(true, 'Wachhalten über die Brücke schaltbar');
  } catch (error) {
    check(false, 'Wachhalten über die Brücke schaltbar', error.message);
  }

  await checkPermissions(contents);
  await checkStartDiagnostics();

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
