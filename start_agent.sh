#!/usr/bin/env bash
set -euo pipefail

# Start local FastAPI helper (tree register + Avalanche Fuji) in background on 8000,
# leaving LiveKit's health-check port (8081) free for the voice worker.
uvicorn backend.main:app --host 127.0.0.1 --port 8000 &
SERVER_PID=$!

# Wait briefly until FastAPI is accepting requests
for _ in $(seq 1 20); do
  if python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/state', timeout=1)" >/dev/null 2>&1; then
    break
  fi
  sleep 0.5
done

export SERVER_URL="http://127.0.0.1:8000"
trap 'kill "${SERVER_PID}" 2>/dev/null || true' EXIT
exec python -m backend.agent start
