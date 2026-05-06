package db

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"log"
	"math/rand"
	"os"
	"time"

	_ "github.com/lib/pq"
)

var DB *sql.DB

func Connect() error {
	dsn := os.Getenv("DATABASE_URL")
	if dsn == "" {
		dsn = "postgres://logforge:logforge_secret@localhost:5432/logforge?sslmode=disable"
	}

	var err error
	DB, err = sql.Open("postgres", dsn)
	if err != nil {
		return fmt.Errorf("open db: %w", err)
	}

	DB.SetMaxOpenConns(25)
	DB.SetMaxIdleConns(10)
	DB.SetConnMaxLifetime(5 * time.Minute)

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	if err = DB.PingContext(ctx); err != nil {
		return fmt.Errorf("ping db: %w", err)
	}
	return nil
}

func Migrate() error {
	schema := `
	CREATE TABLE IF NOT EXISTS logs (
		id           BIGSERIAL PRIMARY KEY,
		service_name TEXT        NOT NULL,
		log_level    TEXT        NOT NULL CHECK (log_level IN ('DEBUG','INFO','WARN','ERROR','FATAL')),
		message      TEXT        NOT NULL,
		tags         TEXT[]      NOT NULL DEFAULT '{}',
		metadata     JSONB,
		created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
	);

	CREATE INDEX IF NOT EXISTS idx_logs_message_fts ON logs USING GIN(to_tsvector('english', message));
	CREATE INDEX IF NOT EXISTS idx_logs_tags        ON logs USING GIN(tags);
	CREATE INDEX IF NOT EXISTS idx_logs_service     ON logs(service_name);
	CREATE INDEX IF NOT EXISTS idx_logs_level       ON logs(log_level);
	CREATE INDEX IF NOT EXISTS idx_logs_created     ON logs(created_at DESC);
	`
	_, err := DB.Exec(schema)
	return err
}

var services = []string{
	"auth-service", "payments-api", "notification-worker",
	"user-profile", "inventory-service", "analytics-pipeline",
	"cdn-proxy", "email-gateway", "search-indexer", "rate-limiter",
	"session-manager", "billing-cron", "webhook-dispatcher", "geo-locator",
}

var levels = []string{"DEBUG", "INFO", "INFO", "INFO", "WARN", "WARN", "ERROR", "ERROR", "FATAL"}

var tagPool = [][]string{
	{"login", "oauth", "jwt"},
	{"stripe", "webhook", "payments", "validation"},
	{"db", "query", "timeout", "postgres"},
	{"cache", "redis", "miss", "eviction"},
	{"http", "latency", "upstream"},
	{"retry", "backoff", "circuit-breaker"},
	{"s3", "upload", "storage"},
	{"email", "smtp", "bounce"},
	{"cron", "scheduled", "job"},
	{"user", "profile", "update"},
	{"rate-limit", "throttle", "429"},
	{"deploy", "rollout", "canary"},
	{"search", "elasticsearch", "indexing"},
	{"geo", "ip-lookup", "cdn"},
	{"fatal", "crash", "panic", "oom"},
}

var messages = []string{
	"OAuth token validation failed: signature mismatch for client_id=%s",
	"Stripe webhook received: event=%s amount=%d status=%s",
	"PostgreSQL query timeout after %dms on table=%s",
	"Redis cache MISS for key=user:%s, fetching from DB",
	"Upstream service %s responded with HTTP 503 after %dms",
	"Retry attempt %d/%d for job=%s, backoff=%dms",
	"S3 multipart upload complete: bucket=%s key=%s size=%dMB",
	"SMTP bounce for recipient=%s@example.com code=550",
	"Cron job %s completed in %dms, processed %d records",
	"User profile update: user_id=%s fields=[email,avatar,timezone]",
	"Rate limit exceeded: client_ip=%s endpoint=%s limit=%d/min",
	"Canary deployment %s at %d%% traffic, p99=%dms",
	"Search index rebuilt: %d documents in %dms",
	"Geo IP lookup: ip=%s → country=%s city=%s latency=%dms",
	"FATAL: OOM killer triggered, rss=%dMB, container restarting",
	"JWT refresh token expired for session=%s, forcing re-auth",
	"Payment intent created: amount=%d currency=usd idempotency_key=%s",
	"Slow query detected: %dms — SELECT * FROM orders WHERE user_id=?",
	"Cache eviction: %d keys removed, memory freed=%dMB",
	"Circuit breaker OPEN for service=%s after %d consecutive failures",
}

func Seed() error {
	var count int
	if err := DB.QueryRow("SELECT COUNT(*) FROM logs").Scan(&count); err != nil {
		return err
	}
	if count >= 500 {
		log.Printf("DB already has %d logs, skipping seed", count)
		return nil
	}

	log.Println("Seeding database with realistic log data...")
	rng := rand.New(rand.NewSource(42))

	tx, err := DB.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	stmt, err := tx.Prepare(`
		INSERT INTO logs (service_name, log_level, message, tags, metadata, created_at)
		VALUES ($1, $2, $3, $4, $5, $6)
	`)
	if err != nil {
		return err
	}
	defer stmt.Close()

	now := time.Now()
	for i := 0; i < 800; i++ {
		service := services[rng.Intn(len(services))]
		level := levels[rng.Intn(len(levels))]
		tags := tagPool[rng.Intn(len(tagPool))]

		msgTemplate := messages[rng.Intn(len(messages))]
		msg := fmt.Sprintf(msgTemplate,
			randStr(rng, 8), randStr(rng, 6), rng.Intn(10000),
			rng.Intn(5000), randStr(rng, 12),
		)

		meta := map[string]interface{}{
			"trace_id":    fmt.Sprintf("tr_%s", randStr(rng, 16)),
			"user_id":     fmt.Sprintf("u_%s", randStr(rng, 8)),
			"http_status": httpStatus(rng, level),
			"host":        fmt.Sprintf("%s-%d.internal", service, rng.Intn(5)+1),
		}
		metaJSON, _ := json.Marshal(meta)

		// Logs spread over the last 7 days
		createdAt := now.Add(-time.Duration(rng.Intn(7*24*60)) * time.Minute)

		pqTags := fmt.Sprintf("{%s}", joinTags(tags))
		if _, err := stmt.Exec(service, level, msg, pqTags, metaJSON, createdAt); err != nil {
			return fmt.Errorf("insert log: %w", err)
		}
	}

	if err := tx.Commit(); err != nil {
		return err
	}
	log.Println("✅ Seed complete: 800 log entries inserted")
	return nil
}

func StartLiveSimulator() {
	rng := rand.New(rand.NewSource(time.Now().UnixNano()))
	go func() {
		for {
			sleep := time.Duration(2+rng.Intn(5)) * time.Second
			time.Sleep(sleep)

			service := services[rng.Intn(len(services))]
			level := levels[rng.Intn(len(levels))]
			tags := tagPool[rng.Intn(len(tagPool))]
			msgTemplate := messages[rng.Intn(len(messages))]
			msg := fmt.Sprintf(msgTemplate,
				randStr(rng, 8), randStr(rng, 6), rng.Intn(10000),
				rng.Intn(5000), randStr(rng, 12),
			)
			meta := map[string]interface{}{
				"trace_id": fmt.Sprintf("tr_%s", randStr(rng, 16)),
				"host":     fmt.Sprintf("%s-%d.internal", service, rng.Intn(5)+1),
				"live":     true,
			}
			metaJSON, _ := json.Marshal(meta)
			pqTags := fmt.Sprintf("{%s}", joinTags(tags))

			_, err := DB.Exec(`
				INSERT INTO logs (service_name, log_level, message, tags, metadata)
				VALUES ($1, $2, $3, $4, $5)
			`, service, level, msg, pqTags, metaJSON)
			if err != nil {
				log.Printf("simulator insert error: %v", err)
			}
		}
	}()
}

const charset = "abcdefghijklmnopqrstuvwxyz0123456789"

func randStr(rng *rand.Rand, n int) string {
	b := make([]byte, n)
	for i := range b {
		b[i] = charset[rng.Intn(len(charset))]
	}
	return string(b)
}

func joinTags(tags []string) string {
	result := ""
	for i, t := range tags {
		if i > 0 {
			result += ","
		}
		result += t
	}
	return result
}

func httpStatus(rng *rand.Rand, level string) int {
	switch level {
	case "ERROR", "FATAL":
		statuses := []int{400, 401, 403, 404, 429, 500, 502, 503, 504}
		return statuses[rng.Intn(len(statuses))]
	case "WARN":
		return 429
	default:
		return 200
	}
}
