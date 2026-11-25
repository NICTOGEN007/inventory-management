#!/usr/bin/env bash
# One-click launcher: MongoDB (Docker) + API + web, then opens the browser.
# Close this window or press Ctrl+C to stop the app (MongoDB is stopped too).
set -e
cd "$(dirname "$(readlink -f "$0")")"

URL="http://localhost:5173"

# Docker daemon
if ! docker info >/dev/null 2>&1; then
  echo "Starting Docker..."
  sudo systemctl start docker
fi

[ -d node_modules ] || npm install
[ -f apps/api/.env ] || cp apps/api/.env.example apps/api/.env

echo "Starting MongoDB..."
docker compose up -d --wait mongo 2>/dev/null || docker compose up -d mongo
until [ "$(docker compose ps --format '{{.Health}}' mongo)" = "healthy" ]; do sleep 2; done

# Load demo data on first run only
if [ ! -f .seeded ]; then
  echo "Loading demo data (first run only)..."
  npm run seed -- --reset && touch .seeded
fi

cleanup() { echo; echo "Stopping..."; docker compose stop mongo >/dev/null 2>&1; }
trap cleanup EXIT

# Open the browser once the web server answers
( until curl -sf -o /dev/null "$URL"; do sleep 1; done; xdg-open "$URL" >/dev/null 2>&1 ) &

# Use port 4000 for the API unless another program already holds it
API_PORT=4000
while ss -ltn "sport = :$API_PORT" | grep -q LISTEN; do API_PORT=$((API_PORT + 1)); done
[ "$API_PORT" != 4000 ] && echo "Port 4000 is busy; running the API on $API_PORT."
export PORT=$API_PORT API_PROXY_TARGET="http://localhost:$API_PORT"

echo "Login: admin@stocksmart.test / Admin@123"
npm run dev
