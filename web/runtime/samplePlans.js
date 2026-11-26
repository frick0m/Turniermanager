// Mitgelieferter Beispielplan (Spezifikation 8.1): wird beim ersten Start in
// die Planablage kopiert, sofern dort noch keine Pläne liegen. Vorhandene
// Pläne des Benutzers werden nie überschrieben.

export const SAMPLE_PLANS = Object.freeze([
  { id: 'beispiel', url: 'assets/plans/beispiel.json' },
]);

/**
 * @param {object} platform Plattformschnittstelle
 * @param {(url:string) => Promise<{ ok:boolean, json(): Promise<any> }>} fetchFn
 * @returns {Promise<boolean>} true, wenn Pläne angelegt wurden
 */
export async function ensureSamplePlans(platform, fetchFn) {
  const existing = await platform.plans.list();
  if (existing.length > 0) return false;
  for (const sample of SAMPLE_PLANS) {
    const response = await fetchFn(sample.url);
    if (!response.ok) throw new Error(`Beispielplan ${sample.url} nicht gefunden`);
    await platform.plans.write(sample.id, await response.json());
  }
  return true;
}
