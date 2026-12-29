// Auslieferung bauen (Spezifikation 11.3): prüft den Stand, testet, baut und legt
// die Pakete nach Version und Commit getrennt neben dem Repository ab.
// - Windows (ZIP und portable EXE): Build.cmd (Doppelklick) oder `node scripts/build-release.js [--smoke]`.
// - Linux (AppImage, .tar.gz, .deb, Flatpak; Doc/Linux.md): build-linux.sh bzw.
//   `node scripts/build-release.js --linux [--smoke]`, nur unter Linux.
// Windows- und Linux-Pakete desselben Commits landen im selben Ordner; vorhandene
// Dateien werden nie überschrieben. Alle Pfade sind relativ zum Repository.
// Nicht Teil des Builds.

import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Ablage neben dem Repository, damit Builds nie in Git landen.
const BUILDS_ROOT = path.resolve(REPO_ROOT, '..', 'Turniermanager-Builds');
const DIST = path.join(REPO_ROOT, 'dist');
const BYTES_PER_MB = 1024 * 1024;

const withSmoke = process.argv.includes('--smoke');
const forLinux = process.argv.includes('--linux');

/** Führt einen Befehl im Repository aus; Ausgabe direkt in die Konsole. */
function run(command, args, { capture = false } = {}) {
  // shell: true, weil npm unter Windows eine .cmd-Datei ist.
  const result = spawnSync(command, args, {
    cwd: REPO_ROOT,
    shell: true,
    encoding: 'utf8',
    stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit',
  });
  if (result.status !== 0) fail(`„${command} ${args.join(' ')}“ ist fehlgeschlagen (Exit-Code ${result.status}).`);
  // Nur hinten kürzen: `git status --porcelain` beginnt mit einer Statusspalte.
  return capture ? result.stdout.trimEnd() : '';
}

function fail(message) {
  console.error(`\nAbbruch: ${message}`);
  process.exit(1);
}

function step(text) {
  console.log(`\n=== ${text}`);
}

/** Nur aus einem Commit bauen: sonst ist nicht nachvollziehbar, was ausgeliefert wurde. */
function checkCleanWorkingTree() {
  const changes = run('git', ['status', '--porcelain'], { capture: true });
  if (changes) fail(`Es gibt nicht committete Änderungen:\n${changes}\nErst committen oder zurücksetzen.`);
}

function sizeMb(file) {
  return (statSync(file).size / BYTES_PER_MB).toFixed(1);
}

const { version, productName } = JSON.parse(readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'));
// Dateinamen wie in package.json → build (artifactName bzw. Standard von electron-builder).
const LINUX_EXTENSIONS = ['AppImage', 'tar.gz', 'deb', 'flatpak'];
const artifacts = forLinux
  ? LINUX_EXTENSIONS.map((ext) => `${productName}-${version}-linux.${ext}`)
  : [`${productName}-${version}-win.zip`, `${productName} ${version}.exe`];
const distScript = forLinux ? 'dist:linux' : 'dist';

// Linux-Pakete lassen sich unter Windows nicht vollständig bauen (Doc/Linux.md, L1).
if (forLinux && process.platform !== 'linux') fail('Die Linux-Pakete werden unter Linux gebaut (build-linux.sh).');
if (!forLinux && process.platform !== 'win32') fail('Die Windows-Pakete werden unter Windows gebaut (Build.cmd).');

step('Stand prüfen');
checkCleanWorkingTree();
const commit = run('git', ['rev-parse', '--short', 'HEAD'], { capture: true });
const target = path.join(BUILDS_ROOT, `${version} (${commit})`);
const existing = artifacts.filter((name) => existsSync(path.join(target, name)));
if (existing.length > 0) fail(`Dieser Stand ist schon abgelegt (${existing.join(', ')}): ${target}`);
console.log(`Version ${version}, Commit ${commit}, ${forLinux ? 'Linux' : 'Windows'}`);

if (!existsSync(path.join(REPO_ROOT, 'node_modules'))) {
  step('Abhängigkeiten installieren');
  // „ci“ statt „install“: ändert package-lock.json nie, sonst gälte der Stand danach als nicht committet.
  run('npm', ['ci']);
}

step('Tests');
run('npm', ['test']);
if (withSmoke) {
  step('Smoke-Test');
  run('npm', ['run', 'test:smoke']);
}

step('Build');
run('npm', ['run', distScript]);

step('Ablegen');
mkdirSync(target, { recursive: true });
for (const name of artifacts) {
  const source = path.join(DIST, name);
  if (!existsSync(source)) fail(`Build-Ergebnis fehlt: ${source}`);
  copyFileSync(source, path.join(target, name));
  console.log(`${name}  ${sizeMb(source)} MB`);
}
console.log(`\nFertig. Abgelegt in:\n${target}`);
