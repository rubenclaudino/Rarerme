#!/usr/bin/env bash
# Installs the app on the running emulator, opens it, and checks what the browser shows:
# with an address bar while the site does not vouch for the app, full screen once it does.
set -uo pipefail
site=https://rarerme-w3ul.onrender.com
mkdir -p shots; failed=0
fail() { echo "::error::$1"; failed=1; }

adb install "$1" || { fail "the APK does not install"; exit 1; }
# A slow emulator's own "isn't responding" messages would cover the browser.
adb shell settings put global hide_error_dialogs 1
adb shell am set-debug-app --persistent com.android.chrome

open_app() { # name, extra browser flag
  adb shell am force-stop com.android.chrome
  adb shell am force-stop com.rarerme.app
  adb shell "echo 'chrome --disable-fre --no-first-run --no-default-browser-check $2' > /data/local/tmp/chrome-command-line"
  adb logcat -c
  adb shell am start -W -n com.rarerme.app/.Main
  sleep 30
  adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS > /dev/null
  adb exec-out screencap -p > "shots/$1.png"
  adb shell uiautomator dump /sdcard/$1.xml > /dev/null && adb pull -q /sdcard/$1.xml shots/ 
  adb logcat -d > "shots/$1.log"
  adb shell dumpsys activity activities | grep -m1 -E 'opResumedActivity|mResumedActivity' > "shots/$1.txt"
  grep -q com.android.chrome "shots/$1.txt" || fail "$1: the browser is not in front: $(cat shots/$1.txt)"
  grep -q 'browser session: true' "shots/$1.log" || fail "$1: the browser gave no session"
  grep -A3 'FATAL EXCEPTION' "shots/$1.log" | grep -q com.rarerme.app && fail "$1: the app crashed"
  echo "::notice::$1: address bar $(grep -c 'rarerme-w3ul.onrender.com' "shots/$1.xml"), texts: $(grep -oE '(text|content-desc)="[^"]+"' "shots/$1.xml" | head -12 | tr '\n' ' ')"
}

why() { # what Android says about the app and the browser, when a check failed
  echo "::warning::$1: $(sed -n '/START u0.*com.rarerme.app/,$p' "shots/$1.log" \
    | grep -E ' (ActivityManager|ActivityTaskManager|AndroidRuntime|RarerMe|lowmemorykiller|DEBUG|cr_[A-Za-z]*|chromium|am_[a-z_]*) *:' \
    | grep -E 'rarerme|RarerMe|chrome|AndroidRuntime|lowmemory|FATAL|cr_' | grep -v 'START u0.*from uid 2000' \
    | cut -c7-240 | head -30 | sed ':a;N;$!ba;s/\n/%0A/g')"
}

# Each kind of opening is tried more than once, because a fault here can come and go.
for try in 1 2; do
  before=$failed; failed=0
  open_app as-is-$try ''
  grep -q 'rarerme-w3ul.onrender.com' shots/as-is-$try.xml || fail "as-is-$try: no address bar found"
  [ $failed = 0 ] || why as-is-$try
  [ $before = 0 ] || failed=1
done
for try in 1 2 3; do
  before=$failed; failed=0
  open_app full-screen-$try "--disable-digital-asset-link-verification-for-url=\"$site\""
  grep -q 'rarerme-w3ul.onrender.com' shots/full-screen-$try.xml && fail "full-screen-$try: the address bar still shows"
  [ $failed = 0 ] || why full-screen-$try
  [ $before = 0 ] || failed=1
done
exit $failed
