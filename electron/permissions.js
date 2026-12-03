// Berechtigungen der Oberfläche (Spezifikation 11.2, Doc/Teil5.md Paket 4).
// Secure by default: Ohne eigene Handler genehmigt Electron jede Anfrage der
// Seite (z. B. Mikrofon, Kamera). Hier ist alles verboten, was nicht
// ausdrücklich freigegeben ist; Ablehnungen landen im technischen Protokoll.
// Bewusst ohne Electron-Import (testbar).

/**
 * Freigegebene Prüfungen (Abfragen ohne Rückfrage):
 * - `speaker-selection`: Liste der Audio-Ausgänge mit Kennungen. Nötig für die
 *   Warnung bei Wechsel oder Wegfall des Ausgabegeräts (5.8); ohne sie liefert
 *   `enumerateDevices` nur einen leeren Eintrag je Geräteart. Mikrofone und
 *   Kameras bleiben verborgen.
 */
export const ALLOWED_PERMISSION_CHECKS = Object.freeze(['speaker-selection']);

/** Lesbare Bezeichnung fürs Protokoll, z. B. „media (audio)“. */
function describePermission(permission, mediaTypes) {
  const types = [mediaTypes].flat().filter(Boolean);
  return types.length > 0 ? `${permission} (${types.join(', ')})` : String(permission);
}

/**
 * @param {object} deps
 * @param {(message: string) => void} deps.log Eintrag ins technische Protokoll
 */
export function createPermissionPolicy({ log }) {
  // Prüfungen kommen bei jeder Geräteabfrage; jede abgelehnte Art nur einmal protokollieren.
  const reportedChecks = new Set();
  return {
    /** Anfrage der Seite (z. B. getUserMedia): nichts freigegeben. */
    request(permission, details) {
      log(`Berechtigung abgelehnt: ${describePermission(permission, details?.mediaTypes)}`);
      return false;
    },

    /** Prüfung ohne Rückfrage (z. B. Gerätenamen, navigator.permissions.query). */
    check(permission, details) {
      if (ALLOWED_PERMISSION_CHECKS.includes(permission)) return true;
      const description = describePermission(permission, details?.mediaType);
      if (!reportedChecks.has(description)) {
        reportedChecks.add(description);
        log(`Berechtigungsprüfung abgelehnt: ${description}`);
      }
      return false;
    },
  };
}

/** Hängt die Regeln an eine Electron-Sitzung; vor dem ersten Fenster aufrufen. */
export function installPermissionPolicy(session, policy) {
  session.setPermissionRequestHandler((_webContents, permission, callback, details) => {
    callback(policy.request(permission, details));
  });
  session.setPermissionCheckHandler((_webContents, permission, _origin, details) => policy.check(permission, details));
  // Geräte wie USB, HID und serielle Schnittstellen: nie.
  session.setDevicePermissionHandler(() => false);
}
