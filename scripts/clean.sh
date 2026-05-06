#!/usr/bin/env bash
set -euo pipefail

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$PROJECT_ROOT"

echo "🧹 Full cleanup — stopping containers, removing volumes & images..."

docker compose down --volumes --rmi local --remove-orphans 2>/dev/null || true

echo ""
echo "🗑️  Removing dangling images..."
docker image prune -f 2>/dev/null || true

echo ""
echo "✅ Cleanup complete. Run ./scripts/up.sh to start fresh."
