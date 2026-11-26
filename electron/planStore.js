// Ablage der Turnierpläne als JSON-Dateien im App-Datenverzeichnis
// (Spezifikation 8.1, 9, 11.5 Nr. 15: eigenes Unterverzeichnis).
// Bewusst ohne Electron-Import: Dateidialoge werden übergeben, damit die
// Ablage unter Node testbar ist.

import { mkdir, readdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { PlatformError, PlatformErrorCode } from '../web/platform/contract.js';

export const PLANS_DIRECTORY = 'turnierplaene';

const INVALID_ID = /[<>:"/\\|?*\u0000-\u001f]/;
const JSON_FILTER = [{ name: 'Turnierplan (JSON)', extensions: ['json'] }];

function assertValidId(id) {
  if (typeof id !== 'string' || id.trim() === '' || id.length > 100 || INVALID_ID.test(id)
      || id === '.' || id === '..' || /[. ]$/.test(id)) {
    throw new PlatformError(PlatformErrorCode.INVALID_ARGUMENT, `Ungültige Plan-ID „${id}“`);
  }
}

function translate(error, what) {
  if (error instanceof PlatformError) return error;
  if (error?.code === 'ENOENT') return new PlatformError(PlatformErrorCode.NOT_FOUND, `${what} nicht gefunden`);
  return new PlatformError(PlatformErrorCode.STORAGE_FAILED, `${what}: ${error?.message ?? error}`);
}

/**
 * @param {string} directory Ordner der Plandateien
 * @param {object} dialogs
 * @param {() => Promise<{ canceled: boolean, filePaths: string[] }>} dialogs.showOpenDialog
 * @param {(defaultName: string) => Promise<{ canceled: boolean, filePath?: string }>} dialogs.showSaveDialog
 */
export function createPlanStore(directory, { showOpenDialog, showSaveDialog }) {
  const fileOf = (id) => path.join(directory, `${id}.json`);
  const ready = mkdir(directory, { recursive: true });

  async function readPlan(id) {
    assertValidId(id);
    await ready;
    let text;
    try {
      text = await readFile(fileOf(id), 'utf8');
    } catch (error) {
      throw translate(error, `Plan „${id}“`);
    }
    try {
      return JSON.parse(text);
    } catch {
      throw new PlatformError(PlatformErrorCode.UNREADABLE, `Plan „${id}“ ist kein gültiges JSON`);
    }
  }

  /** Schreibt erst eine temporäre Datei und benennt sie dann um (kein halb geschriebener Plan). */
  async function writeAtomic(file, text) {
    const temp = `${file}.${process.pid}.tmp`;
    await writeFile(temp, text, 'utf8');
    try {
      await rename(temp, file);
    } catch (error) {
      await unlink(temp).catch(() => {});
      throw error;
    }
  }

  return {
    async list() {
      await ready;
      const names = (await readdir(directory)).filter((name) => name.toLowerCase().endsWith('.json'));
      const entries = await Promise.all(names.map(async (fileName) => {
        const id = fileName.slice(0, -'.json'.length);
        try {
          const plan = JSON.parse(await readFile(path.join(directory, fileName), 'utf8'));
          const name = typeof plan?.name === 'string' && plan.name.trim() !== '' ? plan.name : id;
          return { id, name };
        } catch {
          return { id, name: id };
        }
      }));
      return entries.sort((a, b) => a.name.localeCompare(b.name, 'de'));
    },

    read: readPlan,

    async write(id, plan) {
      assertValidId(id);
      await ready;
      try {
        await writeAtomic(fileOf(id), `${JSON.stringify(plan, null, 2)}\n`);
      } catch (error) {
        throw translate(error, `Plan „${id}“ speichern`);
      }
    },

    async remove(id) {
      assertValidId(id);
      await ready;
      try {
        await unlink(fileOf(id));
      } catch (error) {
        throw translate(error, `Plan „${id}“`);
      }
    },

    async importFile() {
      const result = await showOpenDialog({ title: 'Turnierplan importieren', filters: JSON_FILTER, properties: ['openFile'] });
      if (result.canceled || result.filePaths.length === 0) return { status: 'cancelled' };
      const filePath = result.filePaths[0];
      try {
        return { status: 'ok', fileName: path.basename(filePath), content: await readFile(filePath, 'utf8') };
      } catch (error) {
        throw translate(error, 'Importdatei');
      }
    },

    async exportFile(id) {
      const plan = await readPlan(id);
      const result = await showSaveDialog({ title: 'Turnierplan exportieren', defaultPath: `${id}.json`, filters: JSON_FILTER });
      if (result.canceled || !result.filePath) return { status: 'cancelled' };
      try {
        await writeFile(result.filePath, `${JSON.stringify(plan, null, 2)}\n`, 'utf8');
      } catch (error) {
        throw translate(error, 'Export');
      }
      return { status: 'ok' };
    },
  };
}
