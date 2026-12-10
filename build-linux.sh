#!/usr/bin/env bash
# Linux-Pakete bauen (Doc/Linux.md): AppImage, .tar.gz, .deb und Flatpak.
# Prüft die Voraussetzungen, nennt fehlende Pakete und installiert sie nur nach
# Rückfrage. Danach wie Build.cmd: Stand prüfen, Tests, Build, Ablage unter
# ../Turniermanager-Builds/<Version> (<Commit>)/. Alle Pfade relativ zum Repository.
# Aufruf: ./build-linux.sh [--smoke]
set -euo pipefail
cd "$(dirname "$0")"

# Flatpak-Laufzeit wie in package.json → build.flatpak (runtimeVersion/baseVersion).
readonly FLATPAK_BRANCH="25.08"
readonly FLATPAK_REFS=(
  "org.freedesktop.Platform//${FLATPAK_BRANCH}"
  "org.freedesktop.Sdk//${FLATPAK_BRANCH}"
  "org.electronjs.Electron2.BaseApp//${FLATPAK_BRANCH}"
)
readonly FLATHUB_URL="https://dl.flathub.org/repo/flathub.flatpakrepo"
readonly NODE_MIN_MAJOR=22

missingPackages=()
need() { command -v "$1" > /dev/null 2>&1 || missingPackages+=("$2"); }

# Paketnamen sind unter Fedora (dnf) und Ubuntu/Kubuntu (apt) gleich.
need git git
need node nodejs
need npm npm
need flatpak flatpak
need flatpak-builder flatpak-builder
need ar binutils

# fpm (für das .deb) bringt ein Ruby mit, das libcrypt.so.1 braucht;
# Fedora liefert sie nur noch im Paket libxcrypt-compat.
if ! ldconfig -p 2> /dev/null | grep -q 'libcrypt\.so\.1 '; then
  if command -v dnf > /dev/null 2>&1; then
    missingPackages+=(libxcrypt-compat)
  else
    missingPackages+=(libcrypt1)
  fi
fi

if command -v dnf > /dev/null 2>&1; then
  installCommand="sudo dnf install -y"
elif command -v apt-get > /dev/null 2>&1; then
  installCommand="sudo apt-get install -y"
else
  installCommand=""
fi

askYes() {
  local answer
  read -r -p "$1 [j/N] " answer
  [[ "$answer" == "j" || "$answer" == "J" ]]
}

if (( ${#missingPackages[@]} > 0 )); then
  echo "Es fehlen: ${missingPackages[*]}"
  if [[ -z "$installCommand" ]]; then
    echo "Bitte mit der Paketverwaltung der Distribution installieren und erneut starten."
    exit 1
  fi
  echo "Befehl: $installCommand ${missingPackages[*]}"
  askYes "Jetzt installieren (braucht das Administrator-Passwort)?" || exit 1
  $installCommand "${missingPackages[@]}"
fi

nodeMajor="$(node -p 'process.versions.node.split(".")[0]')"
if (( nodeMajor < NODE_MIN_MAJOR )); then
  echo "Node $(node -v) ist zu alt, nötig ist mindestens ${NODE_MIN_MAJOR}."
  exit 1
fi

# Flatpak-Laufzeit: nur für den eigenen Benutzer, ohne Administratorrechte.
if ! flatpak remotes --user --columns=name | grep -qx flathub; then
  echo "Flatpak-Quelle Flathub fehlt (für den eigenen Benutzer)."
  askYes "Jetzt hinzufügen?" || exit 1
  flatpak remote-add --user --if-not-exists flathub "$FLATHUB_URL"
fi
missingRefs=()
for ref in "${FLATPAK_REFS[@]}"; do
  flatpak info "$ref" > /dev/null 2>&1 || missingRefs+=("$ref")
done
if (( ${#missingRefs[@]} > 0 )); then
  echo "Es fehlt die Flatpak-Laufzeit: ${missingRefs[*]} (einmalig, einige hundert MB)."
  askYes "Jetzt herunterladen?" || exit 1
  flatpak install --user -y flathub "${missingRefs[@]}"
fi

# Der Flatpak-Bau kopiert die ganze App nach $TMPDIR. /tmp liegt bei Fedora im
# Arbeitsspeicher mit Obergrenze bzw. Kontingent (Fehler -122, EDQUOT); deshalb
# ein Ordner auf der Festplatte. Gilt gleich für Fedora und Ubuntu/Kubuntu.
buildTmp="${XDG_CACHE_HOME:-$HOME/.cache}/turniermanager-build-tmp"
rm -rf "$buildTmp"
mkdir -p "$buildTmp"
trap 'rm -rf "$buildTmp"' EXIT
export TMPDIR="$buildTmp"

node scripts/build-release.js --linux "$@"
