# AGENTS.md

Offline, open-source (MIT) timing app for ice-hockey tournaments (youth tournaments with signalled line changes). The authoritative spec is `Turniermanager_Spezifikation_v1.5.md` (German).

**Status:** No code yet. Development starts with Phase 0 (foundations, spec §13). Platform order is strictly Windows → Linux → Android; the Android exploration (§11.5 no. 12) happens at the start of Phase 6, so `web/` must stay free of Electron-specific code and use only standard web APIs available in an Android WebView. An earlier implementation of spec 1.3 (`main/` + `src/`, CommonJS/globals, `state.json`) is **not** part of this repository and is not migrated (§11.5 no. 15) — build the target structure below from scratch.

## Commands

None yet — there is no `package.json`. Add the commands here once Phase 0 sets up the project (planned: `node:test` for the core, electron-builder for builds).

## Architecture (spec §11, decisions in §11.5)

- Platforms by priority: Windows 10/11 x64 (portable EXE) → Linux (AppImage + `.deb`) → Android (signed APK, sideloaded). Electron (current version, **pinned exactly**, no `^`, Node ≥ 24.15) for desktop, **Capacitor** for Android, one shared web core. Single app instance.
- Layout: `web/` (= Capacitor `webDir`, served to Electron via an `app://` protocol, not `file://`) with `core/`, `ui/`, `platform/{contract,memory,electron,capacitor}.js`, `main.js` (the only place that picks the adapter), `assets/{icon,plans}`; `electron/` (main process, `preload.cjs`, SQLite, IPC); `android/` (Capacitor project, checked in); `test/`. `ASSETS/` is git-ignored dev material.
- **ES modules without a bundler:** relative imports with `.js` extension, no bare package specifiers in `core/`/`ui/`; Capacitor plugins via `window.Capacitor.Plugins` inside the Capacitor adapter only. Preload stays CommonJS (`preload.cjs`). Renderer: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `backgroundThrottling: false`, autoplay without gesture. OS access only through the preload API.
- **Core = pure state machine:** `(state, event) → (state, effects)`. Every event carries `{mono, wall}` (`performance.now()`, `Date.now()`); the tick (~50 ms) is an event too. Remaining time is derived from an anchor (value + mono time), never accumulated. Per-block-kind behaviour as strategy objects (game vs. clock block). UI reads only via query functions.
- **Effects:** edge effects (play signal) are deduplicated by key; level effects (music allowed, keep awake, needs save) are reconciled target vs. actual. Effects run isolated after the state update; failures become banners and never stop the timer.
- **Signals:** the next signal is pre-scheduled in Web Audio (`AudioContext` time via `getOutputTimestamp`) and rescheduled/cancelled after every state change; `resume()` the context on every user action and on return from background. Display updates via `requestAnimationFrame`.
- **Undo** = in-memory memento of the state before the change + replay of the elapsed time under the undo rules. Music and device settings are not part of the tournament state.
- **Gaps:** wall vs. mono drift > ~2 s between ticks is never normal elapsed time (standby → pause back-dated to last tick; clock jump → no Endsignal).
- **Persistence:** `node:sqlite` in the Electron main process (IPC), Capacitor SQLite plugin on Android. SQLite as a document store: one `runtime_state` row (JSON snapshot) + key/value `device_settings`; `WAL`, `synchronous=NORMAL`; schema version via `PRAGMA user_version` + in the snapshot; an older app version must not write newer data. Check `node:sqlite` availability at startup. Save on every relevant change and ≥ 1×/s while a game runs, coalesced (one write in flight, latest wins). Plans are JSON files (own `formatVersion`) in the app data directory.
- **Platform contract first** (Phase 0): topics `plans`, `runtime`, `settings`, `media`, `system`; `memory` adapter for browser dev/tests; one contract test runs against all adapters. Android-specific folder/file/audio-device access via a small own Capacitor plugin (SAF, `AudioDeviceCallback`).
- Custom signal sounds are copied into app data on selection. Technical error log: rotating file (2 × 512 KB), no tournament content. Updates are manual; no auto-update.

## Domain rules (spec)

- **The stadium scoreboard is the time master.** There is no interface to it; the operator mirrors it by hand (Start on the referee's whistle, Pause/Weiter, corrections, Sync). The buzzer exists so line changes (Reihenwechsel) happen in sync with the scoreboard.
- **Game blocks** (`normal` only): own timer, status `stopped`/`running`/`paused`/`finished`. Activating one stops music and leaves the timer `stopped` — it **never starts automatically**. While `stopped`, the operator sets **game duration** (own input field; resets remaining time and marks) and **line-change interval** (15–300 s or off) for this run, each optionally (separate checkboxes) as a **runtime default for all following games**: anchored at the block where it was set, applies to that and all later game blocks without a started run, always wins over plan values, plan and schedule unchanged; shown, persisted, revocable (revoking resets a waiting game only if it still has the default values). Corrections only ever change remaining time, never game duration. After Start both are fixed, changeable only via "Block neu starten" (new run, confirmation only when `running`/`paused`, undoable, keeps the previous run's values). Joining a running game: keep duration, correct remaining time in `stopped`, press Start when the scoreboard hits that value. No overtime. Plans carry tournament defaults (game minutes, interval; fallback 24/60) that the editor copies into new game blocks.
- **Clock blocks** (`pause`, `penalty`): no own timer, no Start/Pause/corrections; wall-clock countdown to the planned start of the next block (or tournament end), then "überfällig". Music only in `pause` (or with no tournament running); `penalty` has no music and no Endsignal; `pause` Endsignal is switchable per block (default on). "Pause anpassen" in the main view (+5/−5 min, end at HH:MM) moves the countdown target (active block duration, or the next block's fixed time), no confirmation. The big button shows "Weiter zu: …" (= Nächster Block, no timer start); Space there only shows a hint.
- **Tournament copy:** a loaded plan becomes a tournament copy (incl. runtime start time). During a tournament the editor edits that copy (main time/big button/keys stay usable); "übernehmen" (one confirmation) applies changes to blocks without a started run and not active, inserts/moves only after the active block, recomputes the schedule, never touches game clock/marks/defaults. Tournament start time changes only via load date check (date) and plan correction — not in the main view. The plan file is never written during a tournament; one validated save prompt on "Turnier beenden"/"Neu beginnen" (date from the load check is not a correction). "Turnier zurücksetzen" asks copy vs. file only if they differ. A deleted plan file doesn't affect a running tournament. Runs are deleted on reset/end (no protocol/export); a game run that was never `running` is discarded when left.
- **Time bases:** game clock uses monotonic `performance.now()`; schedule and countdowns use wall-clock time. Active block run time is internal only and **never displayed**. Remaining time is displayed **rounded up** like the scoreboard.
- **No automation:** no auto block change (also not at 00:00), no auto timer start, no auto music start. Only exception: on plan load the block matching the current wall-clock time is activated once (Einstiegsblock; later block wins on overlap). Plan date ≠ today or saved state from another day → ask.
- **One tournament at a time:** load plan → tournament runs; "Turnier zurücksetzen" restarts, "Turnier beenden" closes it (music allowed, sleep allowed, nothing restored). Plan fixes go through the tournament copy (see above).
- **Buzzer marks are on remaining time:** `gameDuration − n × interval` (both from the run) (e.g. 23:00, 22:00 … or 22:30, 21:00 …), firing exactly when remaining time hits the mark value. Each mark is **open**, **sounded** or **silently skipped**. Sounded marks never fire again in the run. **Catch-up rule:** when a downward correction/Sync/undo while `running` crosses open marks, the most recent one fires immediately if it is ≤ 5 s above the new remaining time; the others become silently skipped. Corrections in `stopped`/`paused`/`finished` skip silently. An upward correction re-opens silently skipped marks below the new remaining time. Changing game duration resets all marks. Only `normal` blocks have buzzers. Game remaining time is always `MM:SS` (also ≥ 60 min).
- **Sync:** while running, sets remaining time exactly to the nearest 10 s value (operator presses it when the scoreboard hits a :x0 value); only in `running` — after restore/standby: Weiter first, then Sync. Sync to 00:00 → `finished` + Endsignal. Absolute time input applies at the moment of confirmation.
- **Endsignal:** separate sound (must differ from the line-change buzzer) at 00:00 in game blocks (by elapsing or Sync, not by manual correction) and at most once per run when a pause countdown (Endsignal switched on) continuously reaches 00:00 in the foreground (not after clock/start-time jumps, plan corrections, restore, standby, undo). Every signal also has a visual flash; own signal volume; selectable sounds per device (bundled or own file, warn if both equal, fallback if missing); test tone; warn on audio output change; latency ≤ 100 ms.
- **Runs (Durchläufe):** every block activation creates a run; leaving a block freezes it. Jumping to any block is allowed; for a game block that already ran — via jump **or** "Nächster Block" — ask "Neu starten / Weitermachen" (both take the last run's duration/interval). "Nächster Block" needs confirmation while a game is `running`/`paused` (combined with the restart/continue question into one dialog). **Undo** for 10 s after "Nächster Block", jump or "Block neu starten", single level.
- **Fixed keys:** Space = Start/Pause/Weiter, `S` = Sync, `↑`/`↓` = ±1 s, `Shift`+`↑`/`↓` = ±10 s. Always their fixed function (buttons don't keep focus, no scrolling), also while a time field has focus (time fields are text inputs that never take Space/`S`/arrows; arrows always change remaining time); key repeat ignored; inactive only in free-text fields and dialogs; when unavailable they show a visual hint instead of doing nothing. Unsolicited warnings are banners, never modal. Dialogs focus the safe option; Enter = focused button, Escape = cancel.
- **Restore:** a running game timer comes back `paused` with the interruption duration shown; Standby (desktop) and app-to-background (Android) pause it; resume never continues automatically. Keep system/display awake while a tournament runs.
- **Plan format:** see spec §8 (`formatVersion`, `name`, `plannedStart`, optional defaults, `blocks` in array order with optional `fixedStart`). The JSON format is **not final** — settle it with the plan editor (Phase 2).

## Code quality (spec §11.4)

SOLID + Law of Demeter, applied pragmatically to vanilla JS:
- **SRP:** one job per module (game clock, buzzer marks, schedule, plan validation, runs, state machine). UI renders and forwards input — no domain logic there.
- **OCP:** encapsulate behaviour per block kind (game block vs. clock block); don't scatter `if (type === …)` checks.
- **LSP:** Electron and Capacitor implementations fulfil the full platform interface; the UI must not branch on platform.
- **ISP:** split the platform interface by topic (plans, runtime data, settings, media, system) instead of one big object.
- **DIP:** inject clock, storage and sound output into the core; the core never calls platform APIs itself (that is what makes fake-time tests possible).
- **Demeter:** talk to direct collaborators only — ask the core (`nextLineChange()`-style queries) instead of reaching through its internals (`state.run.timer.marks[0]`).
- Every domain rule in the core gets a test (game duration, interval, runtime default, buzzer marks, rounding, catch-up rule, Sync, corrections incl. `stopped`, Endsignal, undo, jump, restart block, Einstiegsblock, tournament copy/plan correction, restore).
- Abstract only where real variants exist (platforms, block kinds); prefer clarity over extra layers.

## Tests (planned, spec §11)

Core tests with `node:test` and fake time (no framework, no Electron); UI end-to-end in a browser against the `memory` adapter (e.g. Playwright as devDependency); one contract test for all platform adapters; Electron smoke test incl. `node:sqlite`; manual Android checklist; a latency measurement mode for signals.

## Open source and assets (spec §1.2)

- MIT-licensed, intended for GitHub. Keep everything **club-neutral**: no club names, logos or colours in code, docs, sample data or commit messages. Club-specific branding only via settings (optional own logo, spec §10.2) and user plans.
- **No third-party copyrighted content in the repo.** `ASSETS/` is local dev material only and is git-ignored (sample music etc.) — never reference it from code or builds.
- **Signal sounds are synthesized** by the app (Web Audio), no bundled sound files; users may pick own files (copied into app data). The two defaults must be clearly distinguishable.
- Music is never part of a build; at runtime the user picks a music folder and maintains one playlist per device (spec §7).

## Conventions

- User-facing text (UI, comments, error codes) is German — keep new user-facing strings German.
- electron-builder config: `files` whitelist covers only the target layout (`web/**`, `electron/**`) and must never include `ASSETS/`.
- Dependencies: `electron` + `electron-builder` in `devDependencies` only, versions pinned exactly; no runtime dependencies on desktop (`node:sqlite` is built in). Capacitor and its plugins come with Phase 6.
- Builds: Windows EXE on Windows; Linux via WSL2 or the electron-builder Docker image; Android via Android Studio/Gradle. Keep the Android signing key out of the repo.
- Versioning: SemVer, one `CHANGELOG.md` entry per release, version shown in the app ("Über").
- Git: single-person project — commit directly on `master`, no feature branches.
