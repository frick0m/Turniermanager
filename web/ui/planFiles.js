// Planverwaltung (Spezifikation 8.1, 8.2, 12): Speichern, Speichern unter,
// Löschen, Import mit Namenskonflikt, Export. Die Plattformschnittstelle
// liefert nur Dateizugriff; Prüfen und Benennen geschieht hier bzw. im Kern.

import * as q from '../core/queries.js';
import { normalizePlan } from '../core/plan.js';
import { suggestPlanId, uniquePlanName } from '../core/planEditing.js';
import { confirmDialog, messageDialog, openDialog, promptDialog } from './dialog.js';

/** Grundstruktur eines Plans vorhanden? Nur dann ist eine Datei als Plan lesbar (8.1). */
function hasPlanStructure(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) && Array.isArray(value.blocks);
}

/** Speicherform: einheitlich, ohne unbekannte Felder; strukturell kaputte Pläne unverändert. */
function toStorable(plan) {
  try {
    return normalizePlan(plan);
  } catch {
    return plan;
  }
}

/**
 * @param {object} deps
 * @param {object} deps.platform
 * @param {{ getState(): object }} deps.store
 * @param {(message:string) => void} deps.showBanner
 */
export function createPlanFiles({ platform, store, showBanner }) {
  const runningPlanId = () => q.tournamentPlanId(store.getState());
  const runningWarning = 'Das ist der Plan des laufenden Turniers. Das Turnier läuft unverändert mit seiner Turnierkopie weiter.';

  async function existing() {
    return platform.plans.list();
  }

  async function write(id, plan, { raw = false } = {}) {
    try {
      await platform.plans.write(id, raw ? plan : toStorable(plan));
      return true;
    } catch (error) {
      await messageDialog({ title: 'Speichern fehlgeschlagen', lines: [error.message] });
      return false;
    }
  }

  /**
   * Namenskonflikt (8.1): Gibt es schon einen anderen Plan mit diesem Namen,
   * fragt die App: Umbenennen (Standard), Überschreiben oder Abbrechen.
   * @returns {Promise<{ id: string, plan: object } | null>} Ziel-ID und ggf. umbenannter Plan
   */
  async function resolveTarget(plan, ownId = null) {
    const entries = await existing();
    const conflict = entries.find((e) => e.id !== ownId && e.name.toLowerCase() === String(plan.name).toLowerCase());
    if (!conflict) return { id: ownId ?? suggestPlanId(plan.name, entries.map((e) => e.id)), plan };

    const lines = [`Es gibt bereits einen Plan „${conflict.name}“.`];
    if (conflict.id === runningPlanId()) lines.push(runningWarning);
    const choice = await openDialog({
      title: 'Plan mit gleichem Namen',
      lines,
      actions: [
        { label: 'Umbenennen', value: 'rename' },
        { label: 'Überschreiben', value: 'overwrite', variant: 'danger' },
      ],
      focusValue: 'rename',
    });
    if (choice === 'overwrite') return { id: conflict.id, plan };
    if (choice === 'rename') {
      const renamed = { ...plan, name: uniquePlanName(plan.name, entries.map((e) => e.name)) };
      return { id: ownId ?? suggestPlanId(renamed.name, entries.map((e) => e.id)), plan: renamed };
    }
    return null;
  }

  const files = {
    list: existing,

    read: (planId) => platform.plans.read(planId),

    /**
     * Speichert einen Plan aus dem Editor. Ohne `planId` (neuer Plan) wird eine
     * ID aus dem Namen gebildet; bei gleichem Namen wie ein anderer Plan wird
     * nachgefragt.
     * @returns {Promise<{ id: string, plan: object } | null>}
     */
    async save(planId, plan) {
      const target = await resolveTarget(plan, planId);
      if (!target) return null;
      return (await write(target.id, target.plan)) ? target : null;
    },

    /** „Unter neuem Namen speichern“ (8.2). @returns {Promise<{ id, plan }|null>} */
    async saveAs(plan) {
      const name = await promptDialog({
        title: 'Unter neuem Namen speichern',
        label: 'Name des Turniers',
        value: plan.name,
        confirmLabel: 'Speichern',
      });
      if (name === null || name.trim() === '') return null;
      return files.save(null, { ...plan, name: name.trim() });
    },

    /** Löschen mit Bestätigung; beim Plan des laufenden Turniers nur nach Warnung (8.3). */
    async remove(planId, name) {
      const lines = [`„${name}“ wird dauerhaft gelöscht.`];
      if (planId === runningPlanId()) lines.push(runningWarning);
      const ok = await confirmDialog({ title: 'Plan löschen?', lines, confirmLabel: 'Löschen', variant: 'danger' });
      if (!ok) return false;
      try {
        await platform.plans.remove(planId);
        return true;
      } catch (error) {
        await messageDialog({ title: 'Löschen fehlgeschlagen', lines: [error.message] });
        return false;
      }
    },

    /**
     * Import (8.1): Nur nicht als Plan lesbare Dateien werden abgelehnt; Pläne
     * mit Validierungsfehlern werden unverändert importiert und in der Liste
     * gekennzeichnet. Bei gleichem Namen: Umbenennen (Standard), Überschreiben, Abbrechen.
     * @returns {Promise<string|null>} ID des importierten Plans
     */
    async importPlan() {
      let picked;
      try {
        picked = await platform.plans.importFile();
      } catch (error) {
        await messageDialog({ title: 'Import fehlgeschlagen', lines: [error.message] });
        return null;
      }
      if (picked.status !== 'ok') return null;

      let plan;
      try {
        plan = JSON.parse(picked.content);
      } catch {
        plan = null;
      }
      if (!hasPlanStructure(plan)) {
        await messageDialog({
          title: 'Datei ist kein Turnierplan',
          lines: [`„${picked.fileName}“ konnte nicht als Turnierplan gelesen werden. Vorhandene Pläne bleiben unverändert.`],
        });
        return null;
      }
      if (typeof plan.name !== 'string' || plan.name.trim() === '') {
        plan.name = picked.fileName.replace(/.json$/i, '');
      }
      const target = await resolveTarget(plan);
      if (!target) return null;
      return (await write(target.id, target.plan, { raw: true })) ? target.id : null;
    },

    async exportPlan(planId) {
      try {
        const result = await platform.plans.exportFile(planId);
        if (result.status === 'ok') showBanner('Plan exportiert.');
      } catch (error) {
        await messageDialog({ title: 'Export fehlgeschlagen', lines: [error.message] });
      }
    },
  };

  return files;
}
