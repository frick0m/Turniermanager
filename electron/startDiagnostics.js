// Startdiagnose fürs technische Protokoll (11.5 Nr. 16, Doc/Teil5.md Paket 3):
// Versionen, Art des Builds und Startzeiten, ohne Pfade und Turnierinhalte.
// Bewusst ohne Electron-Import (testbar).

/** Läuft die App aus der portablen EXE? Deren Starter (electron-builder) setzt diese Variable. */
export function isPortable(env) {
  return Boolean(env.PORTABLE_EXECUTABLE_DIR);
}

function buildKind(packaged, portable) {
  if (!packaged) return 'Entwicklung';
  return portable ? 'gebaut, portable EXE' : 'gebaut, entpackt';
}

/**
 * @param {object} info
 * @param {string} info.appVersion
 * @param {{ electron: string, chrome: string, node: string }} info.versions
 * @param {boolean} info.packaged gebaute Anwendung statt Start aus dem Quellcode
 * @param {boolean} info.portable aus der portablen EXE gestartet
 * @param {{ platform: string, release: string, arch: string }} info.system
 */
export function describeStart({ appVersion, versions, packaged, portable, system }) {
  return [
    `Start, Version ${appVersion}`,
    `Electron ${versions.electron}, Chromium ${versions.chrome}, Node ${versions.node}`,
    buildKind(packaged, portable),
    `System ${system.platform} ${system.release} ${system.arch}`,
  ].join(', ');
}

/**
 * Anteil der App an der Startzeit; die Entpackzeit der portablen EXE liegt davor.
 * @param {{ readyMs: number, windowMs: number }} times ab Prozessstart
 */
export function describeStartTimes({ readyMs, windowMs }) {
  return `Startzeiten ab Prozessstart: App bereit nach ${Math.round(readyMs)} ms, Fenster angelegt nach ${Math.round(windowMs)} ms`;
}
