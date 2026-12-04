#!/bin/sh
# Installs the self-test APK ($1) on the running emulator, starts it, prints its SCANTEST lines,
# and fails unless every slip passes.
set -eu
log() { adb logcat -d -s ReactNativeJS:V; }
adb install -r "$1"
adb logcat -c
adb shell am start -W -n com.jipaix.ariecoclean/.MainActivity
tries=0
until log | grep -q 'SCANTEST \(DONE\|ERROR\)'; do
  tries=$((tries + 1))
  if [ "$tries" -gt 90 ]; then
    echo 'No SCANTEST DONE line after 3 minutes; last log lines:' >&2
    adb logcat -d | tail -80
    exit 1
  fi
  sleep 2
done
log | grep SCANTEST
# The verdict comes from the final count, which no earlier line pushed out of the log can hide.
done=$(log | sed -n 's/.*SCANTEST DONE \([0-9]*\)\/\([0-9]*\).*/\1 \2/p' | tail -1)
[ -n "$done" ] && [ "${done#* }" -gt 0 ] && [ "${done% *}" = "${done#* }" ]
