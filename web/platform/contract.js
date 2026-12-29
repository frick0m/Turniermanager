// Vertrag der Plattformschnittstelle (Spezifikation 11.1, 11.4 I/L, 11.5 Nr. 11).
//
// Die Oberfläche greift ausschließlich über diese Schnittstelle auf
// Betriebssystemfunktionen zu. Jede Implementierung (memory, electron,
// capacitor) erfüllt den Vertrag vollständig; geprüft durch den gemeinsamen
// Vertragstest (test/platform/contract.js).
//
// Allgemeine Regeln für alle Implementierungen:
// - Alle Methoden außer `onLifecycle`/`onAudioOutputChange` liefern Promises.
// - Übergebene und gelieferte Daten sind Kopien: Eine spätere Änderung am
//   Objekt des Aufrufers wirkt sich nicht auf gespeicherte Daten aus.
// - Fehler werden als `PlatformError` mit einem Code aus `PlatformErrorCode`
//   abgelehnt. Abbruch eines Dialogs durch den Benutzer ist kein Fehler, sondern
//   `{ status: 'cancelled' }`.
//
// Themen und Methoden:
//
// plans – Turnierpläne als JSON (8.1). `id` ist der Dateiname ohne Endung.
//   list()                 → [{ id, name }]  (name aus dem Plan, sonst id)
//   read(id)               → Plan-Objekt; NOT_FOUND, wenn nicht vorhanden; UNREADABLE bei kaputter Datei
//   write(id, plan)        → überschreibt bzw. legt an
//   remove(id)             → NOT_FOUND, wenn nicht vorhanden
//   importFile()           → { status: 'cancelled' } | { status: 'ok', fileName, content }
//                            content ist der rohe Dateiinhalt; Prüfen ist Sache des Kerns.
//   exportFile(id)         → { status: 'cancelled' } | { status: 'ok' }; NOT_FOUND
//
// runtime – Laufzeitzustand des Turniers (9, 11.5 Nr. 1, Nr. 9); Fehler UNAVAILABLE / NEWER_VERSION möglich
//   load()                 → gespeichertes Abbild oder null
//   save(snapshot)         → speichert das gesamte Abbild
//   clear()                → löscht das Abbild
//
// settings – Geräteeinstellungen, Schlüssel/Wert (9)
//   get(key)               → Wert oder null
//   set(key, value)        → value muss JSON-serialisierbar sein
//   getAll()               → { key: value, … }
//
// media – Musik, eigene Signaltöne, eigenes Logo (5.8, 7, 10.2)
//   chooseMusicFolder()    → { status: 'cancelled' } | { status: 'ok', folder: { id, name } }
//   getMusicFolder()       → { id, name } oder null
//   listTracks()           → [{ id, name }] des gewählten Ordners ([] ohne Ordner);
//                            FOLDER_UNAVAILABLE, wenn der Ordner nicht mehr lesbar ist
//   getTrackUrl(trackId)   → abspielbare URL; NOT_FOUND
//   importUserFile(kind)   → kind 'signal' | 'logo'; Datei wird ins App-Datenverzeichnis kopiert
//                            { status: 'cancelled' } | { status: 'ok', file: { id, name } }
//   getUserFileUrl(fileId) → nutzbare URL; NOT_FOUND
//   exportPlaylist(content)→ { status: 'cancelled' } | { status: 'ok' }  (content: String)
//   importPlaylist()       → { status: 'cancelled' } | { status: 'ok', content }
//                            (content: Text der Datei, eigener Export als JSON oder M3U)
//
// system – Systemfunktionen (9.2, 11.5 Nr. 16)
//   getInfo()              → { appVersion, platform }  (platform: 'memory' | 'electron' | 'capacitor')
//   logError(entry)        → technisches Protokoll; entry: { source, message, stack?, level? }
//                            level: 'error' (Standard) oder 'info' (Diagnose, z. B. Signalausgabe)
//   openLogFolder()        → { status: 'ok' } (Ordner des Protokolls im Dateimanager geöffnet)
//                            | { status: 'unavailable' } (Plattform ohne Protokollordner);
//                            FOLDER_UNAVAILABLE, wenn er sich nicht öffnen lässt
//   exportLog()            → { status: 'cancelled' } | { status: 'ok' } (Protokoll über den Speichern-Dialog
//                            des Systems) | { status: 'unavailable' } (Plattform öffnet stattdessen den Ordner)
//   setKeepAwake(on)      → System und Bildschirm wach halten ein/aus
//   onLifecycle(cb)        → Abmeldefunktion; cb(event) mit event aus LifecycleEvent
//   onAudioOutputChange(cb)→ Abmeldefunktion; cb() bei Wechsel/Wegfall des Ausgabegeräts

export const PLATFORM_CONTRACT = Object.freeze({
  plans: Object.freeze(['list', 'read', 'write', 'remove', 'importFile', 'exportFile']),
  runtime: Object.freeze(['load', 'save', 'clear']),
  settings: Object.freeze(['get', 'set', 'getAll']),
  media: Object.freeze([
    'chooseMusicFolder', 'getMusicFolder', 'listTracks', 'getTrackUrl',
    'importUserFile', 'getUserFileUrl', 'exportPlaylist', 'importPlaylist',
  ]),
  system: Object.freeze(['getInfo', 'logError', 'openLogFolder', 'exportLog', 'setKeepAwake', 'onLifecycle', 'onAudioOutputChange']),
});

export const LifecycleEvent = Object.freeze({
  /** Desktop: System geht in Standby (9.2). */
  SUSPEND: 'suspend',
  /** Desktop: System ist aus dem Standby zurück. */
  RESUME: 'resume',
  /** Android: App geht in den Hintergrund. */
  BACKGROUND: 'background',
  /** Android: App ist wieder im Vordergrund. */
  FOREGROUND: 'foreground',
});

export const UserFileKind = Object.freeze({
  SIGNAL: 'signal',
  LOGO: 'logo',
});

export const PlatformErrorCode = Object.freeze({
  NOT_FOUND: 'NOT_FOUND',
  INVALID_ARGUMENT: 'INVALID_ARGUMENT',
  FOLDER_UNAVAILABLE: 'FOLDER_UNAVAILABLE',
  STORAGE_FAILED: 'STORAGE_FAILED',
  /** Datei vorhanden, aber nicht lesbar (z. B. kein gültiges JSON). */
  UNREADABLE: 'UNREADABLE',
  /** Speicher nicht verfügbar (z. B. node:sqlite fehlt); es wird nichts geschrieben (12). */
  UNAVAILABLE: 'UNAVAILABLE',
  /** Daten einer neueren Programmversion: nicht lesen, nicht schreiben (11.5 Nr. 10). */
  NEWER_VERSION: 'NEWER_VERSION',
});

export class PlatformError extends Error {
  constructor(code, message) {
    super(message ?? code);
    this.name = 'PlatformError';
    this.code = code;
  }
}

/** Prüft, dass ein Objekt alle Themen und Methoden des Vertrags besitzt. Wirft sonst. */
export function assertImplementsContract(platform) {
  const missing = [];
  for (const [topic, methods] of Object.entries(PLATFORM_CONTRACT)) {
    for (const method of methods) {
      if (typeof platform?.[topic]?.[method] !== 'function') missing.push(`${topic}.${method}`);
    }
  }
  if (missing.length > 0) {
    throw new TypeError(`Plattform erfüllt den Vertrag nicht, es fehlen: ${missing.join(', ')}`);
  }
  return platform;
}
