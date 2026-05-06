# 🔍 LogForge — Internal Log Tagging & Search Tool

A real-time internal developer tool for searching, tagging, and exploring service logs. Built with **Go + Gin**, **PostgreSQL**, **TypeScript + React (Vite)**, and **Docker**.

---

## 🧱 Stack

| Layer      | Technology                  |
|------------|-----------------------------|
| Frontend   | React 18 + TypeScript + Vite |
| UI Style   | Tailwind CSS (CDN)          |
| Backend    | Go 1.22 + Gin               |
| Database   | PostgreSQL 16               |
| Container  | Docker + Docker Compose     |

---

## 📐 Database Schema

```sql
CREATE TABLE logs (
    id           BIGSERIAL PRIMARY KEY,
    service_name TEXT        NOT NULL,          -- e.g. "auth-service", "payments-api"
    log_level    TEXT        NOT NULL,          -- DEBUG | INFO | WARN | ERROR | FATAL
    message      TEXT        NOT NULL,          -- human-readable log message
    tags         TEXT[]      NOT NULL DEFAULT '{}', -- e.g. {"login","oauth","timeout"}
    metadata     JSONB,                         -- arbitrary key/value pairs (user_id, trace_id, etc.)
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Full-text search index on message
CREATE INDEX idx_logs_message_fts ON logs USING GIN(to_tsvector('english', message));
-- GIN index for fast array tag lookups
CREATE INDEX idx_logs_tags ON logs USING GIN(tags);
-- B-tree indexes for common filters
CREATE INDEX idx_logs_service ON logs(service_name);
CREATE INDEX idx_logs_level   ON logs(log_level);
CREATE INDEX idx_logs_created ON logs(created_at DESC);
```

### Sample Row
```json
{
  "id": 4821,
  "service_name": "payments-api",
  "log_level": "ERROR",
  "message": "Stripe webhook signature validation failed for event evt_abc123",
  "tags": ["stripe", "webhook", "validation", "payments"],
  "metadata": { "trace_id": "abc123", "user_id": "u_99f3", "http_status": 400 },
  "created_at": "2025-05-04T13:22:01Z"
}
```

---

## 🚀 Quick Start

### Prerequisites
- Docker Desktop ≥ 4.x
- Ports **5173** (frontend), **8080** (backend), **5432** (postgres) must be free

### Start everything

```bash
./scripts/up.sh
```

Then open: http://localhost:5173

### Stop

```bash
./scripts/down.sh
```

### Full cleanup (removes volumes & images)

```bash
./scripts/clean.sh
```

---

## 🌐 API Endpoints

| Method | Path                          | Description                              |
|--------|-------------------------------|------------------------------------------|
| GET    | `/api/health`                 | Health check                             |
| GET    | `/api/autocomplete?q=<query>` | Returns matching tags + service names    |
| GET    | `/api/search?q=&level=&service=&tag=&page=` | Full search with filters |
| GET    | `/api/stats`                  | Log level counts, top services           |
| GET    | `/api/sse`                    | Server-Sent Events stream for live logs  |

---

## 🔍 Features

- **Auto-complete**: Debounced, cached (10s) suggestions from real DB — tags + service names
- **Real-time updates**: SSE stream pushes new logs live to the UI
- **Color-coded levels**: Visual severity at a glance (DEBUG/INFO/WARN/ERROR/FATAL)
- **Tag-click routing**: Click any tag → instant filtered search (client-side router)
- **Full-text search**: PostgreSQL GIN index on log messages
- **Metadata preview**: Expandable JSONB metadata per log entry
- **Stats bar**: Live counts by log level + top services

---

## 📂 Project Structure

```
logforge/
├── backend/
│   ├── cmd/server/         # main.go entrypoint
│   ├── internal/
│   │   ├── db/             # DB connection + seed data
│   │   ├── handlers/       # Gin route handlers (search, autocomplete, SSE)
│   │   └── models/         # Log struct
│   ├── Dockerfile
│   └── go.mod
├── frontend/
│   ├── src/
│   │   ├── components/     # SearchBar, LogTable, TagPill, StatsBar, LiveFeed
│   │   ├── hooks/          # useSearch, useAutocomplete, useSSE
│   │   └── lib/            # API client, router
│   ├── Dockerfile
│   └── vite.config.ts
├── scripts/
│   ├── up.sh
│   ├── down.sh
│   └── clean.sh
├── docker-compose.yml
└── README.md
```
