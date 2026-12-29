#!/usr/bin/env bash
# Android-App bauen (Doc/Android.md), ohne Android Studio. Prüft die
# Voraussetzungen und richtet Fehlendes nur nach Rückfrage ein: Systempakete über
# dnf bzw. apt, Node und Android-SDK in ~/Android (feste Version, Prüfsumme).
# Danach Tests, Übernahme von web/ ins Android-Projekt, Bau und Prüfung der
# Berechtigungen. Alle Pfade im Projekt relativ zum Repository.
# Aufruf: ./build-android.sh [--release] [--install]
#   ohne Option   Testversion (Debug) mit eigener App-ID, neben der richtigen App installierbar
#   --release     richtige App, signiert, nur aus einem committeten Stand; Ablage neben dem
#                 Repository in Turniermanager-Builds/<Version> (<Commit>)/ wie die anderen Pakete
#   --install     das Ergebnis auf das per USB verbundene Gerät spielen
#   --create-key  einmalig den Signaturschlüssel erzeugen
# Das Passwort des Schlüssels fragen keytool und apksigner selbst ab. Dieses Skript bekommt es nie zu sehen.
set -euo pipefail
cd "$(dirname "$0")"

# Node 24 verlangt Capacitor 9; der Linux-Build kommt mit Node 22 aus.
readonly NODE_MIN_MAJOR=24
readonly NODE_VERSION="24.24.0"
readonly NODE_URL="https://nodejs.org/dist/v${NODE_VERSION}/node-v${NODE_VERSION}-linux-x64.tar.xz"
readonly NODE_SHA256="e18f625c59096773a08eabc889e41a9b44a265478ca3ad36441b66f8216dde17"
readonly JAVA_MAJOR=21
# Android Command-line Tools 24.0
readonly CMDLINE_TOOLS_URL="https://dl.google.com/android/repository/commandlinetools-linux-17093898_latest.zip"
readonly CMDLINE_TOOLS_SHA256="c71a5ad028f8cd0ed744b0876beb0007f93d082a7ba3e215685bb2b6420da9d3"
readonly SDK_LICENSE_URL="https://developer.android.com/studio/terms"
readonly SDK_PLATFORM="platforms;android-37.0"
readonly SDK_BUILD_TOOLS_VERSION="37.0.0"
readonly TOOLS_DIR="$HOME/Android"
readonly NODE_DIR="$TOOLS_DIR/node-24"
readonly DEBUG_APK="android/app/build/outputs/apk/debug/app-debug.apk"
readonly UNSIGNED_APK="android/app/build/outputs/apk/release/app-release-unsigned.apk"
readonly BUILDS_ROOT="../Turniermanager-Builds"
# Signaturschlüssel, immer außerhalb des Repositorys (Doc/Android.md, Entscheidung 8).
readonly KEY_FILE="${TURNIERMANAGER_KEY:-$HOME/Turniermanager-Schluessel/turniermanager.p12}"
readonly KEY_ALIAS="turniermanager"
# Steht für jeden lesbar in der App, deshalb kein echter Name.
readonly KEY_OWNER="CN=frick0m"
readonly KEY_VALIDITY_DAYS=10950
# Mehr darf die App nicht verlangen. Der Eintrag stammt von AndroidX und gilt nur innerhalb der App.
readonly ALLOWED_PERMISSIONS='\.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION$'

export ANDROID_HOME="${ANDROID_HOME:-$TOOLS_DIR/Sdk}"
# Capacitor-CLI: keine Rückfragen.
export CI=1

fail() { echo "Abbruch: $1" >&2; exit 1; }
step() { printf '\n=== %s\n' "$1"; }
askYes() {
  local answer
  read -r -p "$1 [j/N] " answer || return 1
  [[ "$answer" == "j" || "$answer" == "J" ]]
}

downloadDir=""
trap '[[ -z "$downloadDir" ]] || rm -rf "$downloadDir"' EXIT

# Lädt eine Datei in einen eigenen Ordner unter ~/Android und prüft sie. Pfad danach in $downloaded.
download() {
  local url="$1" sha256="$2"
  mkdir -p "$TOOLS_DIR"
  [[ -n "$downloadDir" ]] || downloadDir="$(mktemp -d "$TOOLS_DIR/.laden-XXXXXX")"
  downloaded="$downloadDir/${url##*/}"
  curl -fL --progress-bar --proto '=https' -o "$downloaded" "$url" || fail "Laden fehlgeschlagen: $url"
  echo "$sha256  $downloaded" | sha256sum --check --quiet || fail "Falsche Prüfsumme, Datei verworfen: $url"
}

nodeMajor() { node -p 'process.versions.node.split(".")[0]' 2> /dev/null || echo 0; }
hasJdk() { "$1" -version 2>&1 | grep -q "^javac ${JAVA_MAJOR}\."; }

# JDK 21 darf neben einem neueren Standard-Java installiert sein.
useJdk() {
  local dir
  if hasJdk javac; then return 0; fi
  for dir in /usr/lib/jvm/*"$JAVA_MAJOR"*; do
    if [[ -x "$dir/bin/javac" ]] && hasJdk "$dir/bin/javac"; then
      export JAVA_HOME="$dir" PATH="$dir/bin:$PATH"
      return 0
    fi
  done
  return 1
}

# Erzeugt den Signaturschlüssel. Ein vorhandener wird nie überschrieben: Ohne ihn gäbe es keine Updates mehr.
createKey() {
  [[ ! -e "$KEY_FILE" ]] || fail "Es gibt schon einen Schlüssel: $KEY_FILE"
  umask 077
  mkdir -p "$(dirname "$KEY_FILE")"
  echo "Es wird gleich zweimal nach dem Passwort gefragt (mindestens 6 Zeichen, die Eingabe bleibt unsichtbar)."
  keytool -genkeypair -storetype PKCS12 -keystore "$KEY_FILE" -alias "$KEY_ALIAS" \
    -keyalg RSA -keysize 4096 -validity "$KEY_VALIDITY_DAYS" -dname "$KEY_OWNER"
  # keytool endet auch bei abgebrochener Eingabe ohne Fehlercode.
  [[ -s "$KEY_FILE" ]] || fail "Es wurde kein Schlüssel erzeugt."
  echo
  echo "Schlüssel erzeugt: $KEY_FILE"
  echo "Jetzt zweimal sichern (Passwortmanager und USB-Stick). Ohne Schlüssel und Passwort sind keine Updates möglich."
}

# Richtet die APK aus, signiert und prüft sie. Bei falschem Passwort ist ein neuer Versuch möglich.
signApk() {
  local target="$1" aligned="$UNSIGNED_APK.aligned"
  "$buildTools/zipalign" -f -P 16 4 "$UNSIGNED_APK" "$aligned"
  until "$buildTools/apksigner" sign --ks "$KEY_FILE" --ks-key-alias "$KEY_ALIAS" --v4-signing-enabled false \
    --out "$aligned.signed" "$aligned"; do
    askYes "Signieren fehlgeschlagen. Noch einmal versuchen?" || exit 1
  done
  "$buildTools/apksigner" verify --print-certs "$aligned.signed" | grep -E "certificate (DN|SHA-256 digest)"
  mkdir -p "$(dirname "$target")"
  cp -n "$aligned.signed" "$target"
}

install=false release=false createKey=false
for option in "$@"; do
  case "$option" in
    --install) install=true ;;
    --release) release=true ;;
    --create-key) createKey=true ;;
    *) fail "Unbekannte Option: $option (erlaubt: --release, --install, --create-key)" ;;
  esac
done

step "Voraussetzungen"
[[ "$(uname -sm)" == "Linux x86_64" ]] || fail "Gebaut wird nur unter Linux auf x64 (dafür gibt es die Android-Werkzeuge)."

# Systempakete; die Namen unterscheiden sich zwischen Fedora (dnf) und Ubuntu/Kubuntu (apt).
if command -v dnf > /dev/null 2>&1; then
  installCommand="sudo dnf install -y"
  jdkPackage="java-${JAVA_MAJOR}-openjdk-devel" adbPackage="android-tools" xzPackage="xz"
elif command -v apt-get > /dev/null 2>&1; then
  installCommand="sudo apt-get install -y"
  jdkPackage="openjdk-${JAVA_MAJOR}-jdk-headless" adbPackage="adb" xzPackage="xz-utils"
else
  installCommand=""
  jdkPackage="JDK ${JAVA_MAJOR}" adbPackage="adb" xzPackage="xz"
fi
missingPackages=()
need() { command -v "$1" > /dev/null 2>&1 || missingPackages+=("$2"); }
need curl curl
need unzip unzip
need xz "$xzPackage"
if $install; then need adb "$adbPackage"; fi
useJdk || missingPackages+=("$jdkPackage")
if (( ${#missingPackages[@]} > 0 )); then
  echo "Es fehlen: ${missingPackages[*]}"
  [[ -n "$installCommand" ]] || fail "Bitte mit der Paketverwaltung der Distribution installieren und erneut starten."
  echo "Befehl: $installCommand ${missingPackages[*]}"
  askYes "Jetzt installieren (braucht das Administrator-Passwort)?" || exit 1
  $installCommand "${missingPackages[@]}"
  useJdk || fail "JDK $JAVA_MAJOR wird auch nach der Installation nicht gefunden."
fi

if $createKey; then
  step "Signaturschlüssel"
  createKey
  exit 0
fi

# Vor dem Bau prüfen, damit nicht erst am Ende auffällt, dass etwas fehlt.
if $release; then
  [[ -f "$KEY_FILE" ]] || fail "Kein Signaturschlüssel in $KEY_FILE. Einmalig erzeugen: ./build-android.sh --create-key"
  changes="$(git status --porcelain)"
  [[ -z "$changes" ]] || fail "Es gibt nicht committete Änderungen:"$'\n'"$changes"
fi

# Node: das des Systems, wenn es neu genug ist, sonst ein eigenes nur für diesen Bau.
if (( $(nodeMajor) < NODE_MIN_MAJOR )); then
  if [[ ! -x "$NODE_DIR/bin/node" ]]; then
    echo "Es fehlt Node $NODE_MIN_MAJOR. Node $NODE_VERSION käme nach $NODE_DIR (rund 200 MB), das Node des Systems bleibt."
    askYes "Jetzt von nodejs.org laden?" || exit 1
    download "$NODE_URL" "$NODE_SHA256"
    mkdir "$downloadDir/node"
    tar -xJf "$downloaded" -C "$downloadDir/node" --strip-components=1
    [[ ! -e "$NODE_DIR" ]] || fail "$NODE_DIR ist vorhanden, aber unvollständig. Bitte prüfen und entfernen."
    mv "$downloadDir/node" "$NODE_DIR"
  fi
  export PATH="$NODE_DIR/bin:$PATH"
fi
(( $(nodeMajor) >= NODE_MIN_MAJOR )) || fail "Node in $NODE_DIR ist älter als $NODE_MIN_MAJOR. Bitte prüfen und entfernen."

# Android-SDK. sdkmanager nimmt die Lizenz von Google beim Laden ohne Rückfrage an (Command-line Tools 24),
# deshalb holt dieses Skript die Zustimmung ein.
sdkManager="$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager"
if [[ ! -x "$sdkManager" ]]; then
  echo "Es fehlen die Android-Kommandozeilenwerkzeuge in $ANDROID_HOME (rund 170 MB zu laden)."
  askYes "Jetzt von Google laden?" || exit 1
  download "$CMDLINE_TOOLS_URL" "$CMDLINE_TOOLS_SHA256"
  unzip -q "$downloaded" -d "$downloadDir"
  [[ ! -e "$ANDROID_HOME/cmdline-tools/latest" ]] || fail "$ANDROID_HOME/cmdline-tools/latest ist vorhanden, aber unvollständig. Bitte prüfen und entfernen."
  mkdir -p "$ANDROID_HOME/cmdline-tools"
  mv "$downloadDir/cmdline-tools" "$ANDROID_HOME/cmdline-tools/latest"
fi
buildTools="$ANDROID_HOME/build-tools/$SDK_BUILD_TOOLS_VERSION"
hasSdkParts() { [[ -d "$ANDROID_HOME/${SDK_PLATFORM/;//}" && -x "$buildTools/aapt2" ]]; }
if ! hasSdkParts; then
  echo "Es fehlen Teile des Android-SDK: $SDK_PLATFORM, build-tools;$SDK_BUILD_TOOLS_VERSION (rund 270 MB zu laden)."
  echo "Dafür gilt die Lizenz von Google: $SDK_LICENSE_URL"
  askYes "Lizenz annehmen und jetzt laden?" || exit 1
  "$sdkManager" "$SDK_PLATFORM" "build-tools;$SDK_BUILD_TOOLS_VERSION" || true
  hasSdkParts || fail "Das Android-SDK ist unvollständig (Laden fehlgeschlagen)."
fi

if $install; then
  adb get-state > /dev/null 2>&1 || fail "Kein Gerät bereit: USB-Kabel und Freigabe am Gerät prüfen (adb devices)."
fi
echo "Node $(node -v), $(javac -version 2>&1), Android-SDK in $ANDROID_HOME"

# Schlägt an, wenn Pakete fehlen oder ihre Version nicht mehr zu package.json passt.
if ! npm ls --depth=0 > /dev/null 2>&1; then
  step "Abhängigkeiten"
  npm ci
fi

if $release; then
  version="$(node -p 'require("./package.json").version')"
  target="$BUILDS_ROOT/$version ($(git rev-parse --short HEAD))/Turniermanager-$version-android.apk"
  [[ ! -e "$target" ]] || fail "Dieser Stand ist schon abgelegt: $target"
  apk="$UNSIGNED_APK" gradleTask="assembleRelease"
else
  apk="$DEBUG_APK" gradleTask="assembleDebug"
fi

step "Tests"
npm test

step "Web-Teil übernehmen"
npx cap sync android

step "Bau"
(cd android && bash gradlew --no-daemon --console=plain "$gradleTask")

step "Berechtigungen"
permissions="$("$buildTools/aapt2" dump permissions "$apk" | sed -n "s/^uses-permission[^:]*: name='\([^']*\)'.*/\1/p")"
unexpected="$(grep -Ev "$ALLOWED_PERMISSIONS" <<< "$permissions" || true)"
[[ -z "$unexpected" ]] || fail "Die App verlangt unerwartete Berechtigungen:"$'\n'"$unexpected"
echo "Keine Berechtigungen gegenüber dem System, auch kein Internet."

if $release; then
  step "Signieren"
  signApk "$target"
  apk="$target"
fi

echo
echo "Fertig: $apk ($(du -h "$apk" | cut -f1))"
if $install; then
  step "Installieren"
  adb install -r "$apk"
fi
