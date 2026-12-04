#!/bin/sh
# Install the video downloader in this project, not into the system Python.
set -eu
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
PYTHON=${VIDEO_WIZARD_PYTHON:-python3}
if ! command -v "$PYTHON" >/dev/null 2>&1; then
  printf '%s\n' 'Python 3.10 or newer is required. Set VIDEO_WIZARD_PYTHON to its executable.' >&2
  exit 1
fi
PYTHON=$(command -v "$PYTHON")
"$PYTHON" -c 'import sys; assert sys.version_info >= (3, 10), "Python 3.10 or newer is required"'
mkdir -p "$ROOT/.studio/yt-dlp" "$ROOT/.studio/bin"
"$PYTHON" -m pip install --upgrade --target "$ROOT/.studio/yt-dlp" 'yt-dlp[default]==2026.11.23'
printf '%s\n' "$PYTHON" > "$ROOT/.studio/yt-dlp/.python-path"
cat > "$ROOT/.studio/bin/yt-dlp" <<'WRAPPER'
#!/bin/sh
set -eu
TOOL_DIR=$(CDPATH= cd -- "$(dirname -- "$0")/../yt-dlp" && pwd)
PYTHON=$(cat "$TOOL_DIR/.python-path")
export PYTHONPATH="$TOOL_DIR${PYTHONPATH:+:$PYTHONPATH}"
exec "$PYTHON" -m yt_dlp "$@"
WRAPPER
chmod 700 "$ROOT/.studio/bin/yt-dlp"
printf '%s\n' 'Project-local downloader installed. Deno is also needed for some YouTube videos.'
