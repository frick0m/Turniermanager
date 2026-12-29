// Verkleinerte Darstellung auf Smartphones (Spezifikation 10, Doc/Android.md, Entscheidung 11).
// Die Oberfläche ist ab 720 logischen Pixeln Höhe ausgelegt, ein Smartphone hat im Querformat
// nur rund 400. Dort bekommt die Seite eine größere logische Breite, und die WebView verkleinert
// alles gleichmäßig. Voraussetzung sind die WebView-Einstellungen in MainActivity.java.

/** Kleinste Bildschirmhöhe, für die die Oberfläche ausgelegt ist. */
export const MIN_SCREEN_HEIGHT_PX = 720;

/**
 * Logische Seitenbreite im Querformat oder `null`, wenn der Bildschirm groß genug ist.
 * @param {{ width: number, height: number }} screen Bildschirmgröße in logischen Pixeln, Ausrichtung beliebig
 */
export function scaledViewportWidth({ width, height }) {
  const shortSide = Math.min(width, height);
  const longSide = Math.max(width, height);
  if (!(shortSide > 0) || shortSide >= MIN_SCREEN_HEIGHT_PX) return null;
  return Math.round((MIN_SCREEN_HEIGHT_PX * longSide) / shortSide);
}

/** Stellt die Seite auf kleinen Bildschirmen um; auf Tablets bleibt sie unverändert. */
export function applySmallScreenViewport(document, screen) {
  const width = scaledViewportWidth(screen);
  if (width === null) return;
  document.querySelector('meta[name="viewport"]').setAttribute('content', `width=${width}`);
}
