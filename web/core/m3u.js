// M3U-Playlists anderer Programme (Spezifikation 7.2, Import).
//
// Reine Funktionen ohne Plattform: unter Node testbar, später auch für Android.
// - Ein Eintrag ist ein Dateipfad: absolut, relativ oder als file://-Adresse,
//   mit „\“ oder „/“. Kommentare und Zusatzangaben (#EXTM3U, #EXTINF …) und
//   Web-Adressen werden übergangen.
// - Die Pfade werden nie geöffnet, sondern nur mit der Titelliste des
//   Musikordners abgeglichen. Zugeordnet wird über das Pfadende
//   („D:\Musik\Pause\Titel 1.mp3“ → „Pause/Titel 1.mp3“), damit auch Playlists
//   von einem anderen Gerät passen; sonst über den Dateinamen, wenn er im
//   Musikordner nur einmal vorkommt. Groß- und Kleinschreibung zählt nicht.

const URL_PATTERN = /^[a-z][a-z0-9+.-]*:\/\//i;
const FILE_URL_PATTERN = /^file:\/\//i;
const LINE_BREAK = /\r\n|\r|\n/;

/** Vergleichsform eines Pfadteils: Unicode vereinheitlicht (Umlaute), klein geschrieben. */
const comparable = (segment) => segment.normalize('NFC').toLowerCase();

/** Pfadteile in Vergleichsform, ohne leere und „.“-Teile. */
function pathSegments(filePath) {
  return filePath.replace(/\\/g, '/').split('/')
    .filter((segment) => segment !== '' && segment !== '.')
    .map(comparable);
}

/** Pfad aus einem Eintrag; file://-Adressen werden dekodiert. */
function entryPath(entry) {
  if (!FILE_URL_PATTERN.test(entry)) return entry;
  const withoutScheme = entry.replace(FILE_URL_PATTERN, '');
  try {
    return decodeURIComponent(withoutScheme);
  } catch {
    return withoutScheme;
  }
}

/** Endet `segments` mit allen Teilen von `suffix`? */
function endsWith(segments, suffix) {
  if (suffix.length > segments.length) return false;
  const offset = segments.length - suffix.length;
  return suffix.every((segment, index) => segments[offset + index] === segment);
}

/**
 * Einträge einer M3U-Datei in der Reihenfolge der Datei, wie geschrieben.
 * @param {string} content
 * @returns {string[]}
 */
export function m3uEntries(content) {
  const entries = [];
  for (const rawLine of content.split(LINE_BREAK)) {
    const line = rawLine.trim();
    if (line === '' || line.startsWith('#')) continue;
    if (URL_PATTERN.test(line) && !FILE_URL_PATTERN.test(line)) continue;
    entries.push(line);
  }
  return entries;
}

/**
 * Ordnet Einträge den Titeln des Musikordners zu.
 * @param {Iterable<string>} names Titel-IDs (Pfad relativ zum Musikordner mit „/“)
 * @returns {(entry: string) => string | null} Titel-ID oder null (nicht gefunden bzw. mehrdeutig)
 */
export function createTrackMatcher(names) {
  /** Dateiname in Vergleichsform → Titel mit diesem Dateinamen */
  const byFileName = new Map();
  for (const name of names) {
    const segments = pathSegments(name);
    const fileName = segments.at(-1);
    if (!byFileName.has(fileName)) byFileName.set(fileName, []);
    byFileName.get(fileName).push({ name, segments });
  }

  return (entry) => {
    const segments = pathSegments(entryPath(entry));
    const candidates = byFileName.get(segments.at(-1)) ?? [];
    // Längstes passendes Pfadende gewinnt: „Pause/x.mp3“ vor „x.mp3“.
    let best = null;
    for (const candidate of candidates) {
      if (endsWith(segments, candidate.segments) && (!best || candidate.segments.length > best.segments.length)) {
        best = candidate;
      }
    }
    if (best) return best.name;
    return candidates.length === 1 ? candidates[0].name : null;
  };
}
