// Feste Tastenbelegung (Spezifikation 10.1):
//   Leertaste          Start / Pause / Weiter
//   S (auch s)         Sync ▼ (abrunden, App geht nach)
//   Shift + S          Sync ▲ (aufrunden, App geht vor)
//   ↑ / ↓              Restzeit +1 s / −1 s
//   Shift + ↑ / ↓      Restzeit +10 s / −10 s
//
// - Die Tasten lösen immer ihre feste Funktion aus, egal welches Element
//   zuletzt angeklickt wurde, und scrollen nichts.
// - Zeitfelder nehmen diese Tasten nicht auf; dort wirkt ebenfalls die feste Funktion.
// - Inaktiv nur in Freitextfeldern und solange ein Dialog offen ist; im Dialog
//   werden sie verschluckt (auch keine Dialog-Schaltfläche per Leertaste).
// - Gedrückt gehaltene Tasten (Wiederholung) werden ignoriert.

import { SyncDirection } from '../core/time.js';
import { isDialogOpen } from './dialog.js';

function isFreeTextField(target) {
  if (!(target instanceof HTMLElement)) return false;
  if (target.dataset.timefield === 'true') return false;
  if (target instanceof HTMLTextAreaElement || target.isContentEditable) return true;
  if (target instanceof HTMLInputElement) {
    return !['checkbox', 'radio', 'button', 'submit', 'range'].includes(target.type);
  }
  // Auswahllisten (z. B. Reihenzeit) sind keine Freitextfelder: Die Pfeiltasten
  // ändern dort die Restzeit, nicht die Auswahl.
  return false;
}

function commandFor(event) {
  if (event.ctrlKey || event.altKey || event.metaKey) return null;
  if (event.code === 'Space' || event.key === ' ') return { name: 'space' };
  if (event.key?.toLowerCase() === 's' || event.code === 'KeyS') {
    return { name: 'sync', direction: event.shiftKey ? SyncDirection.UP : SyncDirection.DOWN };
  }
  if (event.key === 'ArrowUp') return { name: 'adjust', seconds: event.shiftKey ? 10 : 1 };
  if (event.key === 'ArrowDown') return { name: 'adjust', seconds: event.shiftKey ? -10 : -1 };
  return null;
}

/**
 * @param {{ space(): void, sync(direction: string): void, adjust(seconds:number): void }} handlers
 * @returns {() => void} Abmeldefunktion
 */
export function installFixedKeys(handlers, target = window) {
  function onKeyDown(event) {
    if (isFreeTextField(event.target)) return;
    const command = commandFor(event);
    if (!command) return;
    if (isDialogOpen()) {
      // Im Dialog wirken die festen Tasten nicht – und lösen auch keine
      // Dialog-Schaltfläche aus (Leertaste aus Gewohnheit beim Pfiff).
      // Dialoge werden mit Enter, Escape oder per Tippen bedient.
      event.preventDefault();
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (event.repeat) return;
    if (command.name === 'space') handlers.space();
    else if (command.name === 'sync') handlers.sync(command.direction);
    else handlers.adjust(command.seconds);
  }

  // Chromium löst eine fokussierte Schaltfläche bei Leertaste erst beim Loslassen aus.
  function onKeyUp(event) {
    if (isFreeTextField(event.target)) return;
    if (commandFor(event)) event.preventDefault();
  }

  target.addEventListener('keydown', onKeyDown, true);
  target.addEventListener('keyup', onKeyUp, true);
  return () => {
    target.removeEventListener('keydown', onKeyDown, true);
    target.removeEventListener('keyup', onKeyUp, true);
  };
}
