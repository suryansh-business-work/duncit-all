#!/bin/sh
# One-time Google sign-in for the notetaker, done by a person. Opens a normal
# Chromium (nothing drives it) on the worker's saved profile and shows it over a
# password-protected VNC. Stop the worker first; publish 5900 on 127.0.0.1 only
# (see README.md). The browser sandbox stays on.
set -eu
: "${PROFILE_DIR:?}" "${CHROMIUM_PATH:?}" "${DISPLAY:?}"

# The worker is stopped, so a lock in the profile is left over from it.
rm -f "$PROFILE_DIR"/Singleton*

password=$(mktemp)
vnc=''
cleanup() {
  rm -f "$password"
  [ -z "$vnc" ] || kill "$vnc" 2>/dev/null || true
}
trap cleanup EXIT
trap 'exit 130' INT TERM

echo 'Choose a password for this VNC session: type it twice, then press Enter at "Write password to".'
x11vnc -storepasswd "$password"
x11vnc -display "$DISPLAY" -rfbport 5900 -rfbauth "$password" -forever -quiet &
vnc=$!

echo 'Connect a VNC viewer to the tunnelled port 5900, sign in, then press Ctrl+C here.'
"$CHROMIUM_PATH" --user-data-dir="$PROFILE_DIR" --password-store=basic --lang=en-US \
  --no-first-run --no-default-browser-check --window-size=1280,720 https://accounts.google.com/
