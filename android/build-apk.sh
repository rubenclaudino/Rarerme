#!/usr/bin/env bash
# Builds and signs the app. On Ubuntu it needs:
#   apt-get install aapt apksigner zipalign dalvik-exchange libandroid-23-java android-sdk-platform-23
# Usage: KEY_PASSWORD=... android/build-apk.sh path/to/rarerme.keystore path/to/RarerMe.apk
set -euo pipefail
key=$(realpath "$1"); out=$(realpath -m "$2")
cd "$(dirname "$0")/src"
jar=/usr/lib/android-sdk/platforms/android-23/android.jar
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
mkdir "$work/gen" "$work/classes"
aapt package -f -m -J "$work/gen" -M AndroidManifest.xml -S res -I "$jar" -0 arsc -F "$work/app.apk"
javac -nowarn -source 8 -target 8 -bootclasspath "$jar" -d "$work/classes" $(find java "$work/gen" -name '*.java')
dalvik-exchange --dex --min-sdk-version=26 --output="$work/classes.dex" "$work/classes"
(cd "$work" && aapt add app.apk classes.dex > /dev/null)
zipalign -p 4 "$work/app.apk" "$work/aligned.apk"
apksigner sign --ks "$key" --ks-pass env:KEY_PASSWORD --out "$out" "$work/aligned.apk"
apksigner verify --verbose "$out"
