#!/bin/sh
# Burner as an app: starts the bridge (if it is not already running), then opens it in a
# fullscreen Firefox window with its own profile. Closing the window stops the bridge this
# script started. Nothing else is touched: your normal Firefox is left alone.
HERE=$(cd "$(dirname "$0")" && pwd)
PORT=${BURNER_PORT:-8765}
BRIDGE=${BURNER_BRIDGE:-$HERE/burner_bridge.py}
PY=${BURNER_PY:-python3}
FIREFOX=${BURNER_FIREFOX:-firefox}
DATA=${XDG_DATA_HOME:-$HOME/.local/share}/burner
PROF=$DATA/firefox-profile
URL="http://127.0.0.1:$PORT/?app"
mkdir -p "$PROF" || exit 1

# first-run screens and prompts off; the page may close its own window (the Quit button)
cat > "$PROF/user.js" <<'PREFS'
user_pref("browser.shell.checkDefaultBrowser", false);
user_pref("browser.aboutwelcome.enabled", false);
user_pref("browser.startup.homepage_override.mstone", "ignore");
user_pref("startup.homepage_welcome_url", "");
user_pref("datareporting.policy.dataSubmissionEnabled", false);
user_pref("toolkit.telemetry.reportingpolicy.firstRun", false);
user_pref("browser.sessionstore.resume_from_crash", false);
user_pref("browser.tabs.warnOnClose", false);
user_pref("dom.allow_scripts_to_close_windows", true);
user_pref("dom.disable_beforeunload", true);
user_pref("full-screen-api.warning.timeout", 0);
user_pref("browser.translations.automaticallyPopup", false);
user_pref("extensions.pocket.enabled", false);
PREFS

up() { curl -fs -o /dev/null "http://127.0.0.1:$PORT/"; }
started=
if ! up; then
  command -v notify-send >/dev/null 2>&1 && notify-send -i burner "Burner" "Starting..." 2>/dev/null
  "$PY" "$BRIDGE" --port "$PORT" >"$DATA/bridge.log" 2>&1 &
  started=$!
  n=0
  until up; do
    n=$((n+1))
    if [ "$n" -gt 150 ] || ! kill -0 "$started" 2>/dev/null; then
      echo "Burner: the bridge did not start. See $DATA/bridge.log" >&2
      kill "$started" 2>/dev/null
      exit 1
    fi
    sleep 0.2
  done
fi
cleanup() { [ -n "$started" ] && kill "$started" 2>/dev/null; }
trap cleanup EXIT INT TERM

"$FIREFOX" --new-instance --kiosk --name burner --class burner --profile "$PROF" "$URL"
