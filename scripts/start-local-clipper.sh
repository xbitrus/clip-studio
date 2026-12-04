#!/bin/sh
# Run the existing private local workspace. No changes to system services.
set -eu
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
DB="$ROOT/.studio/local-db"
SOCKET="$ROOT/.studio/local-socket"
ENV="$ROOT/apps/web/.env.local"
if [ ! -f "$ENV" ] || [ ! -s "$DB/PG_VERSION" ]; then
  printf '%s\n' 'Local configuration is missing. Set up the private database and apps/web/.env.local first.' >&2
  exit 1
fi
if ! command -v pg_ctl >/dev/null 2>&1 || ! command -v ffmpeg >/dev/null 2>&1; then
  printf '%s\n' 'PostgreSQL tools and FFmpeg are required to run the local clipper.' >&2
  exit 1
fi
if ! pg_ctl -D "$DB" status >/dev/null 2>&1; then
  mkdir -p "$SOCKET"
  chmod 700 "$SOCKET"
  pg_ctl -D "$DB" -l "$ROOT/.studio/local-db.log" -o "-h 127.0.0.1 -p 55439 -k \"$SOCKET\"" start
fi
printf '%s\n' 'Open http://app.video-wizard.localhost:3010/shorts'
if [ -x "$ROOT/.studio/bin/yt-dlp" ]; then
  VIDEO_WIZARD_YTDLP_PATH="$ROOT/.studio/bin/yt-dlp"
  export VIDEO_WIZARD_YTDLP_PATH
fi
cd "$ROOT/apps/web"
exec ./node_modules/.bin/next dev --hostname 127.0.0.1 --port 3010
