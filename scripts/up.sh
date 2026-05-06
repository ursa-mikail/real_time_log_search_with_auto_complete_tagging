#!/usr/bin/env bash
set -euo pipefail

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$PROJECT_ROOT"

# ─── Port checks ────────────────────────────────────────────────────────────
PORTS=(5173 8080 5432)
PORT_NAMES=("Frontend" "Backend" "PostgreSQL")

echo "🔍 Checking ports..."
for i in "${!PORTS[@]}"; do
  PORT=${PORTS[$i]}
  NAME=${PORT_NAMES[$i]}
  if lsof -iTCP:"$PORT" -sTCP:LISTEN -t &>/dev/null; then
    echo "⚠️  Port $PORT ($NAME) is in use. Attempting to free it..."
    PID=$(lsof -iTCP:"$PORT" -sTCP:LISTEN -t)
    kill -9 "$PID" 2>/dev/null || true
    sleep 1
    if lsof -iTCP:"$PORT" -sTCP:LISTEN -t &>/dev/null; then
      echo "❌ Could not free port $PORT. Please stop the process manually."
      exit 1
    fi
    echo "✅ Port $PORT freed."
  fi
done

echo ""
echo "🚀 Starting LogForge..."
docker compose up --build -d

echo ""
echo "⏳ Waiting for services to be healthy..."
sleep 5

echo ""
echo "✅ LogForge is running!"
echo ""
echo "   🌐 Frontend  → http://localhost:5173"
echo "   🔧 Backend   → http://localhost:8080/api/health"
echo "   🐘 Postgres  → localhost:5432 (db: logforge)"
echo ""
echo "   📋 Logs: docker compose logs -f"
echo "   🛑 Stop: ./scripts/down.sh"
