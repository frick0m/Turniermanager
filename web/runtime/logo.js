// Eigenes Logo (Spezifikation 10.2): optionales Bild in der Kopfzeile,
// Geräteeinstellung „logo“ = { fileId, name }. Die Datei wird beim Auswählen
// von der Plattform in das App-Datenverzeichnis kopiert (media.importUserFile).

import { UserFileKind } from '../platform/contract.js';

export const LOGO_SETTINGS_KEY = 'logo';
const MAX_ID_LENGTH = 120;
const MAX_NAME_LENGTH = 200;

/** Gespeicherten Wert prüfen; alles Unerwartete gilt als „kein Logo“. */
export function normalizeLogoSetting(value) {
  if (!value || typeof value !== 'object') return null;
  const { fileId, name } = value;
  if (typeof fileId !== 'string' || fileId.length === 0 || fileId.length > MAX_ID_LENGTH) return null;
  return { fileId, name: typeof name === 'string' ? name.slice(0, MAX_NAME_LENGTH) : '' };
}

/**
 * @param {object} deps
 * @param {object} deps.platform Plattformschnittstelle (settings, media)
 * @param {(message: string, id?: string) => void} [deps.onWarning]
 */
export function createLogo({ platform, onWarning = () => {} }) {
  let setting = null;
  let url = null;
  let version = 0;

  async function resolveUrl() {
    url = null;
    if (!setting) return;
    try {
      url = await platform.media.getUserFileUrl(setting.fileId);
    } catch (error) {
      onWarning(`Eigenes Logo nicht gefunden – bitte in den Einstellungen neu wählen. (${error.message})`, 'logo');
    }
  }

  async function save(next) {
    await platform.settings.set(LOGO_SETTINGS_KEY, next);
    setting = next;
    await resolveUrl();
    version += 1;
  }

  return {
    async load() {
      try {
        setting = normalizeLogoSetting(await platform.settings.get(LOGO_SETTINGS_KEY));
      } catch {
        setting = null;
      }
      await resolveUrl();
      version += 1;
    },

    /** Bild wählen und übernehmen. @returns {Promise<boolean>} gewählt */
    async choose() {
      const result = await platform.media.importUserFile(UserFileKind.LOGO);
      if (result.status !== 'ok') return false;
      await save({ fileId: result.file.id, name: result.file.name });
      return true;
    },

    async remove() {
      await save(null);
    },

    /** Bild ließ sich nicht anzeigen (z. B. defekte Datei): Hinweis, Kopfzeile ohne Logo. */
    reportBroken() {
      if (!url) return;
      url = null;
      version += 1;
      onWarning('Eigenes Logo kann nicht angezeigt werden – bitte in den Einstellungen ein anderes Bild wählen.', 'logo');
    },

    get version() {
      return version;
    },
    get url() {
      return url;
    },
    get name() {
      return setting?.name ?? null;
    },
  };
}
