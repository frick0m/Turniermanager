// Reihenwechsel-Buzzer-Marken (Spezifikation 5.4, 5.5).
//
// Die Marken hängen an der Restzeit: Marke n = Spieldauer − n × Reihenzeit,
// solange sie über 00:00 liegt. Die Marke 00:00 gehört dem Endsignal (5.7).
// Jede Marke ist offen, ertönt oder still übersprungen. Gespeichert werden nur
// die ertönten und die übersprungenen Werte; alle übrigen sind offen.

export const CATCH_UP_WINDOW_MS = 5000;

export const MarkState = Object.freeze({
  OPEN: 'open',
  SOUNDED: 'sounded',
  SKIPPED: 'skipped',
});

/** Wie eine Überschreitung von Marken behandelt wird. */
export const CrossingMode = Object.freeze({
  /** Zeitablauf im Status running: die erreichte Marke ertönt. */
  ELAPSE: 'elapse',
  /** Korrektur nach unten, Sync oder Rückgängig bei laufendem Timer: Nachhol-Regel (5.5). */
  CATCH_UP: 'catchUp',
  /** Korrektur in stopped, paused oder finished: still übersprungen. */
  SILENT: 'silent',
});

/** Markenwerte in ms, absteigend, ohne 00:00. Reihenzeit null = keine Marken. */
export function markValues(durationMs, intervalSeconds) {
  if (intervalSeconds === null || intervalSeconds === undefined) return [];
  const step = intervalSeconds * 1000;
  const values = [];
  for (let value = durationMs - step; value > 0; value -= step) values.push(value);
  return values;
}

export function emptyMarks() {
  return { sounded: [], skipped: [] };
}

export function markState(marks, value) {
  if (marks.sounded.includes(value)) return MarkState.SOUNDED;
  if (marks.skipped.includes(value)) return MarkState.SKIPPED;
  return MarkState.OPEN;
}

/** Offene Marken eines Spieldurchlaufs, absteigend. */
export function openMarks(game) {
  return markValues(game.durationMs, game.intervalSeconds)
    .filter((value) => markState(game.marks, value) === MarkState.OPEN);
}

/**
 * Nächste offene Marke bei der Restzeit oder darunter, sonst null (5.6).
 * Eine offene Marke genau auf der Restzeit (z. B. im Status stopped genau auf
 * 23:00 gestellt) ist die nächste: Sie ertönt beim Start bzw. bei „Weiter“.
 */
export function nextOpenMark(game, remainingMs) {
  return openMarks(game).find((value) => value <= remainingMs) ?? null;
}

/**
 * Marken nach einem Wechsel der Restzeit von `from` auf `to` (5.5).
 * - Nach unten: überschrittene offene Marken ertönen bzw. werden still
 *   übersprungen, je nach `mode`. Es ertönt höchstens eine Marke: die zuletzt
 *   überschrittene (die niedrigste).
 * - Eine genau getroffene Marke (Marke = to) zählt bei Zeitablauf und
 *   Nachhol-Regel als erreicht. Bei einer Korrektur in stopped, paused oder
 *   finished ist sie dagegen nicht überschritten und bleibt offen: Wer vor dem
 *   Anpfiff genau auf 23:00 stellt und beim Sprung der Tafel auf 23:00 startet,
 *   hört den Buzzer beim Start.
 * - Nach oben (nur Korrekturen): still übersprungene Marken, die wieder unter
 *   oder genau auf der neuen Restzeit liegen, sind wieder offen (z. B. Tippfehler
 *   7:00 statt 17:00, zurück auf genau 17:00 → 17:00 ertönt). Ertönte bleiben ertönt.
 * @returns {{ marks: { sounded: number[], skipped: number[] }, soundedMark: number|null }}
 */
export function crossMarks(game, from, to, mode) {
  const { marks } = game;
  if (to > from) {
    return { marks: { ...marks, skipped: marks.skipped.filter((value) => value > to) }, soundedMark: null };
  }
  const reached = (value) => value > to || (value === to && mode !== CrossingMode.SILENT);
  const crossed = openMarks(game).filter((value) => value <= from && reached(value));
  if (crossed.length === 0) return { marks, soundedMark: null };

  const lowest = Math.min(...crossed);
  let soundedMark = null;
  if (mode === CrossingMode.ELAPSE) soundedMark = lowest;
  else if (mode === CrossingMode.CATCH_UP && lowest - to <= CATCH_UP_WINDOW_MS) soundedMark = lowest;

  const skipped = crossed.filter((value) => value !== soundedMark);
  return {
    marks: {
      sounded: soundedMark === null ? marks.sounded : [...marks.sounded, soundedMark],
      skipped: [...marks.skipped, ...skipped],
    },
    soundedMark,
  };
}

/**
 * Marken für neu eingestellte Werte im Status stopped (4.4): Eine geänderte
 * Spieldauer setzt alle Marken zurück; Marken über einer bereits korrigierten
 * Restzeit gelten als still übersprungen (Einstieg in ein laufendes Spiel),
 * eine Marke genau auf der Restzeit bleibt offen.
 */
export function marksForWaitingGame(durationMs, intervalSeconds, remainingMs) {
  return {
    sounded: [],
    skipped: markValues(durationMs, intervalSeconds).filter((value) => value > remainingMs),
  };
}
