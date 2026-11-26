// Eigene Dateien des Benutzers (eigene Signaltöne, eigenes Logo) werden beim
// Auswählen in das App-Datenverzeichnis kopiert und bleiben so verfügbar,
// auch wenn das Original verschoben oder gelöscht wird (Spezifikation 5.8, 10.2).
// Bewusst ohne Electron-Import: Der Dateidialog wird übergeben (testbar).

import { copyFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

import { PlatformError, PlatformErrorCode, UserFileKind } from '../web/platform/contract.js';
import { USER_FILES_PREFIX } from './app-protocol.js';

export const USER_FILES_DIRECTORY = 'dateien';

const FILTERS = Object.freeze({
  [UserFileKind.SIGNAL]: [{ name: 'Tondateien', extensions: ['wav', 'mp3', 'ogg', 'oga', 'm4a', 'aac', 'flac', 'webm'] }],
  [UserFileKind.LOGO]: [{ name: 'Bilder', extensions: ['png', 'jpg', 'jpeg', 'svg'] }],
});

const VALID_ID = /^(signal|logo)-[a-z0-9]+\.[a-z0-9]{2,5}$/;

/**
 * @param {string} directory Zielordner der Kopien
 * @param {{ showOpenDialog: (options: object) => Promise<{ canceled: boolean, filePaths: string[] }> }} dialogs
 * @param {() => string} [makeSuffix] eindeutiger Namensteil (für Tests austauschbar)
 */
export function createUserFileStore(directory, { showOpenDialog }, makeSuffix = () => Date.now().toString(36)) {
  return {
    async importUserFile(kind) {
      if (!FILTERS[kind]) {
        throw new PlatformError(PlatformErrorCode.INVALID_ARGUMENT, `Unbekannte Dateiart „${kind}“`);
      }
      const result = await showOpenDialog({
        title: kind === UserFileKind.SIGNAL ? 'Signalton wählen' : 'Logo wählen',
        filters: FILTERS[kind],
        properties: ['openFile'],
      });
      if (result.canceled || result.filePaths.length === 0) return { status: 'cancelled' };
      const source = result.filePaths[0];
      const extension = path.extname(source).toLowerCase().replace(/[^.a-z0-9]/g, '') || '.bin';
      const id = `${kind}-${makeSuffix()}${extension}`;
      try {
        await mkdir(directory, { recursive: true });
        await copyFile(source, path.join(directory, id));
      } catch (error) {
        throw new PlatformError(PlatformErrorCode.STORAGE_FAILED, `Datei konnte nicht übernommen werden: ${error.message}`);
      }
      return { status: 'ok', file: { id, name: path.basename(source) } };
    },

    async getUserFileUrl(fileId) {
      if (typeof fileId !== 'string' || !VALID_ID.test(fileId)) {
        throw new PlatformError(PlatformErrorCode.NOT_FOUND, `Datei „${fileId}“ nicht gefunden`);
      }
      return `app://local${USER_FILES_PREFIX}${encodeURIComponent(fileId)}`;
    },
  };
}
