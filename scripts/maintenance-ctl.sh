#!/bin/sh
# Start or stop the LaunchAgent (07:00, 13:00, 22:00 local) for the maintenance script.
set -e
ROOT="/Users/qltshego/smh-connect/smme-tracker"
SRC="$ROOT/scripts/com.smme-tracker.maintenance.plist"
DEST="$HOME/Library/LaunchAgents/com.smme-tracker.maintenance.plist"
LABEL="com.smme-tracker.maintenance"

case "${1:-}" in
  start)
    mkdir -p "$HOME/Library/LaunchAgents" "$ROOT/logs"
    cp "$SRC" "$DEST"
    launchctl unload "$DEST" 2>/dev/null || true
    launchctl load "$DEST"
    echo "Loaded $LABEL — daily 07:00, 13:00, and 22:00. Run once now with:"
    echo "  python3 $ROOT/scripts/maintenance_agent.py"
    ;;
  stop)
    if [ -f "$DEST" ]; then
      launchctl unload "$DEST" 2>/dev/null || true
      rm -f "$DEST"
    fi
    if [ -f "$ROOT/logs/maintenance.pid" ]; then
      kill "$(cat "$ROOT/logs/maintenance.pid")" 2>/dev/null || true
      rm -f "$ROOT/logs/maintenance.pid"
    fi
    echo "Stopped $LABEL"
    ;;
  status)
    launchctl list | grep -F "$LABEL" || echo "$LABEL is not loaded"
    ;;
  *)
    echo "Usage: $0 start|stop|status"
    exit 1
    ;;
esac
