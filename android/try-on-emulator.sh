#!/usr/bin/env bash
# Installs the app on the running emulator, opens it twice and keeps screenshots in shots/.
set -euo pipefail
site=https://rarerme-w3ul.onrender.com
mkdir -p shots
adb install android/app/build/outputs/apk/debug/app-debug.apk
adb shell am set-debug-app --persistent com.android.chrome

open_app() {
  adb shell am force-stop com.android.chrome
  adb shell am force-stop com.rarerme.app
  adb shell "echo '$1' > /data/local/tmp/chrome-command-line"
  adb shell monkey -p com.rarerme.app -c android.intent.category.LAUNCHER 1
  sleep 3; adb exec-out screencap -p > "shots/$2-1.png"
  sleep 25; adb exec-out screencap -p > "shots/$2-2.png"
  adb shell dumpsys activity activities | grep -E 'ResumedActivity|topResumed' | tee "shots/$2.txt"
}

adb logcat -c
# As it is today, then as it will be once the site serves assetlinks.json for the release key.
open_app "chrome --disable-fre --no-first-run --no-default-browser-check" as-is
open_app "chrome --disable-fre --no-first-run --no-default-browser-check --disable-digital-asset-link-verification-for-url=\"$site\"" full-screen
adb logcat -d > shots/logcat.txt
adb shell pidof com.android.chrome
! grep -A5 'FATAL EXCEPTION' shots/logcat.txt | grep -q com.rarerme.app
