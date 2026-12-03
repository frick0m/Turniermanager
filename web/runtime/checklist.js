// Einsatz-Checkliste (Spezifikation 10.3): kurze Aufbau-Checkliste, die beim
// Laden eines Plans angeboten wird und jederzeit erreichbar ist. Sie blockiert
// nichts. Der Haken-Stand gilt nur für das laufende Turnier; das automatische
// Anbieten lässt sich je Gerät abschalten.
// Geräteeinstellung „checklist“ = { tournamentId, checked: [id], autoShow }.

export const CHECKLIST_SETTINGS_KEY = 'checklist';

/** Punkte der Checkliste; `platforms` begrenzt einen Punkt auf bestimmte Plattformen. */
export const CHECKLIST_ITEMS = Object.freeze([
  { id: 'power', text: 'Netzteil angeschlossen' },
  { id: 'audio-cable', text: 'Audio per Kabel mit der Lautsprecheranlage verbunden' },
  { id: 'sound-check', text: 'Testton beider Signale abgespielt, Signal- und Musiklautstärke eingestellt' },
  { id: 'music', text: 'Musikordner und Playlist bereit' },
  {
    id: 'desktop',
    platforms: ['electron', 'memory'],
    text: 'Windows: Updates pausiert, Benachrichtigungen aus („Nicht stören“), keine anderen Programme mit Ton im Vordergrund',
  },
  {
    id: 'android',
    platforms: ['capacitor', 'memory'],
    text: 'Android: „Nicht stören“ bzw. Flugmodus aktiv – ein Anruf schickt die App in den Hintergrund und pausiert den Spieltimer',
  },
  { id: 'plan', text: 'Plan geladen, Datum und Startzeit geprüft' },
  { id: 'sync', text: 'Sync an der Stadionuhr einmal geübt' },
].map(Object.freeze));

const KNOWN_IDS = new Set(CHECKLIST_ITEMS.map((item) => item.id));

/** Punkte für eine Plattform (`memory` = Browser-Entwicklung: alle). */
export function checklistItemsFor(platformName) {
  return CHECKLIST_ITEMS.filter((item) => !item.platforms || item.platforms.includes(platformName));
}

/** Gespeicherten Wert prüfen; Unbekanntes fällt auf die Voreinstellung zurück. */
export function normalizeChecklistSetting(value) {
  const source = value && typeof value === 'object' ? value : {};
  return {
    tournamentId: typeof source.tournamentId === 'string' ? source.tournamentId : null,
    checked: Array.isArray(source.checked) ? [...new Set(source.checked.filter((id) => KNOWN_IDS.has(id)))] : [],
    autoShow: source.autoShow !== false,
  };
}

/**
 * @param {object} deps
 * @param {object} deps.platform Plattformschnittstelle (settings, system)
 * @param {(message: string, id?: string) => void} [deps.onWarning]
 */
export function createChecklist({ platform, onWarning = () => {} }) {
  let setting = normalizeChecklistSetting(null);
  let items = checklistItemsFor('memory');
  let open = false;
  let version = 0;
  let cachedView = null;

  function changed() {
    version += 1;
    cachedView = null;
  }

  async function save() {
    try {
      await platform.settings.set(CHECKLIST_SETTINGS_KEY, setting);
    } catch (error) {
      onWarning(`Checkliste konnte nicht gespeichert werden: ${error.message}`, 'checklist-save');
    }
  }

  function update(next) {
    setting = next;
    changed();
    save();
  }

  return {
    async load() {
      try {
        setting = normalizeChecklistSetting(await platform.settings.get(CHECKLIST_SETTINGS_KEY));
      } catch {
        setting = normalizeChecklistSetting(null);
      }
      try {
        items = checklistItemsFor((await platform.system.getInfo()).platform);
      } catch {
        // Plattform unbekannt: alle Punkte zeigen
      }
      changed();
    },

    /**
     * Turnier geladen, zurückgesetzt oder beendet. Ein neues Turnier beginnt mit
     * leerer Liste und öffnet sie, sofern nicht abgeschaltet. Dasselbe Turnier
     * (z. B. nach der Wiederherstellung) behält den Haken-Stand.
     */
    tournamentChanged(tournamentId) {
      if (tournamentId === setting.tournamentId) return;
      update({ ...setting, tournamentId, checked: [] });
      open = tournamentId !== null && setting.autoShow;
    },

    setChecked(id, checked) {
      if (!KNOWN_IDS.has(id)) return;
      const others = setting.checked.filter((entry) => entry !== id);
      update({ ...setting, checked: checked ? [...others, id] : others });
    },

    setAutoShow(on) {
      update({ ...setting, autoShow: Boolean(on) });
    },

    setOpen(on) {
      if (open === Boolean(on)) return;
      open = Boolean(on);
      changed();
    },

    get version() {
      return version;
    },

    view() {
      if (cachedView) return cachedView;
      const checked = new Set(setting.checked);
      const list = items.map((item) => ({ id: item.id, text: item.text, checked: checked.has(item.id) }));
      cachedView = Object.freeze({
        version,
        open,
        autoShow: setting.autoShow,
        items: list,
        done: list.filter((item) => item.checked).length,
        total: list.length,
      });
      return cachedView;
    },
  };
}
