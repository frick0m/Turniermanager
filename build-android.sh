#!/usr/bin/env bash
# Android-App bauen (Doc/Android.md), ohne Android Studio. Prüft die
# Voraussetzungen, nennt Fehlendes und installiert nur nach Rückfrage. Danach
# Tests, Übernahme von web/ ins Android-Projekt, Bau und Prüfung der
# Berechtigungen. Alle Pfade relativ zum Repository.
# Bisher entsteht nur die Testversion (Debug); die signierte App folgt mit A7.
# Aufruf: ./build-android.sh [--install]
#   --install  Testversion auf das per USB verbundene Gerät spielen
set -euo pipefail
cd "$(dirname "$0")"

readonly NODE_MIN_MAJOR=24 # Capacitor 9; der Linux-Build kommt mit Node 22 aus
readonly JAVA_MAJOR=21
readonly SDK_PLATFORM="platforms;android-37.0"
readonly SDK_BUILD_TOOLS_VERSION="37.0.0"
readonly LOCAL_NODE="$HOME/Android/node-24/bin"
readonly APK="android/app/build/outputs/apk/debug/app-debug.apk"
# Mehr darf die App nicht verlangen. Der Eintrag stammt von AndroidX und gilt nur innerhalb der App.
readonly ALLOWED_PERMISSIONS='\.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION$'

export ANDROID_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}"
# Capacitor-CLI: keine Rückfragen.
export CI=1

fail() { echo "Abbruch: $1" >&2; exit 1; }
step() { printf '\n=== %s\n' "$1"; }
askYes() {
  local answer
  read -r -p "$1 [j/N] " answer || return 1
  [[ "$answer" == "j" || "$answer" == "J" ]]
}
nodeMajor() { node -p 'process.versions.node.split(".")[0]' 2> /dev/null || echo 0; }

install=false
case "${1:-}" in
  "") ;;
  --install) install=true ;;
  *) fail "Unbekannte Option: $1 (erlaubt: --install)" ;;
esac

step "Voraussetzungen"
if (( $(nodeMajor) < NODE_MIN_MAJOR )) && [[ -x "$LOCAL_NODE/node" ]]; then export PATH="$LOCAL_NODE:$PATH"; fi
(( $(nodeMajor) >= NODE_MIN_MAJOR )) \
  || fail "Node $NODE_MIN_MAJOR fehlt. Von nodejs.org laden, Prüfsumme prüfen und nach $(dirname "$LOCAL_NODE") entpacken."
javac -version 2>&1 | grep -q "^javac ${JAVA_MAJOR}\." \
  || fail "JDK $JAVA_MAJOR fehlt (Fedora: sudo dnf install java-${JAVA_MAJOR}-openjdk-devel)."
sdkManager="$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager"
[[ -x "$sdkManager" ]] || fail "Android-Kommandozeilenwerkzeuge fehlen in $ANDROID_HOME (Einrichtung: Doc/Android.md)."
buildTools="$ANDROID_HOME/build-tools/$SDK_BUILD_TOOLS_VERSION"
if [[ ! -d "$ANDROID_HOME/${SDK_PLATFORM/;//}" || ! -d "$buildTools" ]]; then
  echo "Es fehlen Teile des Android-SDK: $SDK_PLATFORM, build-tools;$SDK_BUILD_TOOLS_VERSION"
  askYes "Jetzt laden (sdkmanager zeigt vorher die Lizenz)?" || exit 1
  "$sdkManager" "$SDK_PLATFORM" "build-tools;$SDK_BUILD_TOOLS_VERSION"
fi
if $install; then
  command -v adb > /dev/null 2>&1 || fail "adb fehlt (Fedora: sudo dnf install android-tools)."
  adb get-state > /dev/null 2>&1 || fail "Kein Gerät bereit: USB-Kabel und Freigabe am Gerät prüfen (adb devices)."
fi
echo "Node $(node -v), $(javac -version 2>&1), Android-SDK in $ANDROID_HOME"

if [[ ! -d node_modules/@capacitor/android ]]; then
  step "Abhängigkeiten"
  npm ci
fi

step "Tests"
npm test

step "Web-Teil übernehmen"
npx cap sync android

step "Bau"
(cd android && bash gradlew --no-daemon --console=plain assembleDebug)

step "Berechtigungen"
permissions="$("$buildTools/aapt2" dump permissions "$APK" | sed -n "s/^uses-permission: name='\(.*\)'.*/\1/p")"
unexpected="$(grep -Ev "$ALLOWED_PERMISSIONS" <<< "$permissions" || true)"
[[ -z "$unexpected" ]] || fail "Die App verlangt unerwartete Berechtigungen:"$'\n'"$unexpected"
echo "Keine Berechtigungen gegenüber dem System, auch kein Internet."

echo
echo "Testversion: $APK ($(du -h "$APK" | cut -f1))"
if $install; then
  step "Installieren"
  adb install -r "$APK"
fi
