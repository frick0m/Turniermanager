// Technisches Protokoll (Spezifikation 11.5 Nr. 16): kleine rotierende
// Logdatei (2 × 512 KB) im App-Datenverzeichnis mit technischen Fehlern und
// Diagnosen, ohne Turnierinhalte. Bewusst ohne Electron-Import (testbar).

import { appendFile, mkdir, rename, stat } from 'node:fs/promises';
import path from 'node:path';

import { PlatformError, PlatformErrorCode } from '../web/platform/contract.js';

export const LOG_DIRECTORY = 'logs';
export const LOG_FILE_NAME = 'turniermanager.log';

/**
 * @param {string} directory
 * @param {object} [options]
 * @param {number} [options.maxBytes] ab dieser Größe wird auf `.1` rotiert
 * @param {() => Date} [options.now]
 */
export function createLogFile(directory, { maxBytes = 512 * 1024, now = () => new Date() } = {}) {
  const file = path.join(directory, LOG_FILE_NAME);
  const previous = `${file}.1`;
  let queue = Promise.resolve();

  async function write(line) {
    await mkdir(directory, { recursive: true });
    try {
      if ((await stat(file)).size >= maxBytes) await rename(file, previous);
    } catch {
      // Datei existiert noch nicht
    }
    await appendFile(file, `${now().toISOString()} ${line.replace(/\r?\n/g, ' ⏎ ')}\n`, 'utf8');
  }

  /** Hängt eine Zeile an; Schreibvorgänge laufen nacheinander, Fehler werden verschluckt. */
  function append(line) {
    queue = queue.then(() => write(line)).catch(() => {});
    return queue;
  }

  return {
    path: file,
    append,
    /** Diagnose-Eintrag (Stufe info). */
    info(source, message) {
      return append(`[info] [${source}] ${message}`);
    },
    /**
     * Öffnet den Protokollordner im Dateimanager (Doc/Teil5.md Paket 3). Nur dieser
     * feste Ordner, ohne Angaben von der Oberfläche.
     * @param {(folder: string) => Promise<string>} openPath wie `shell.openPath`: '' bei Erfolg, sonst Fehlermeldung
     */
    async openFolder(openPath) {
      await mkdir(directory, { recursive: true });
      const problem = await openPath(directory);
      if (problem) throw new PlatformError(PlatformErrorCode.FOLDER_UNAVAILABLE, problem);
      return { status: 'ok' };
    },
  };
}
