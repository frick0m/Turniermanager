// Erkennung von Takt-Lücken (Spezifikation 11.5 Nr. 8).
// Zwischen zwei Takten (ca. 50 ms) vergeht normalerweise kaum Zeit. Eine große
// Lücke oder ein Auseinanderlaufen von realer und monotoner Zeit gilt nie als
// normaler Zeitablauf.

export const GAP_THRESHOLD_MS = 2000;

export const GapKind = Object.freeze({
  /** Normaler Zeitablauf zwischen zwei Takten. */
  NONE: 'none',
  /** Monotone Zeit ist stark fortgeschritten: Standby, Hintergrund oder eingefrorenes Fenster. */
  STALL: 'stall',
  /** Reale Uhrzeit ist gegenüber der monotonen Zeit gesprungen: Systemuhr geändert (oder Standby mit angehaltener monotoner Uhr). */
  WALL_JUMP: 'wallJump',
});

/**
 * Ordnet die Zeit zwischen zwei Takten ein.
 * @param {{mono:number, wall:number} | null} previous letzter Takt
 * @param {{mono:number, wall:number}} current aktueller Takt
 * @returns {{ kind: string, monoDelta: number, wallDelta: number }}
 */
export function classifyTickGap(previous, current) {
  if (!previous) {
    return { kind: GapKind.NONE, monoDelta: 0, wallDelta: 0 };
  }
  const monoDelta = current.mono - previous.mono;
  const wallDelta = current.wall - previous.wall;

  let kind = GapKind.NONE;
  if (monoDelta > GAP_THRESHOLD_MS) {
    kind = GapKind.STALL;
  } else if (Math.abs(wallDelta - monoDelta) > GAP_THRESHOLD_MS) {
    kind = GapKind.WALL_JUMP;
  }
  return { kind, monoDelta, wallDelta };
}
