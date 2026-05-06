package handlers

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"logforge/internal/db"
	"logforge/internal/models"
)

// ─── Autocomplete cache ───────────────────────────────────────────────────────

type autocompleteCache struct {
	mu        sync.RWMutex
	data      *models.AutocompleteResult
	expiresAt time.Time
}

var acCache = &autocompleteCache{}

func getAutocompleteData() (*models.AutocompleteResult, error) {
	acCache.mu.RLock()
	if acCache.data != nil && time.Now().Before(acCache.expiresAt) {
		defer acCache.mu.RUnlock()
		return acCache.data, nil
	}
	acCache.mu.RUnlock()

	acCache.mu.Lock()
	defer acCache.mu.Unlock()

	// Double-check after acquiring write lock
	if acCache.data != nil && time.Now().Before(acCache.expiresAt) {
		return acCache.data, nil
	}

	result := &models.AutocompleteResult{}

	// Get all distinct tags (unnested)
	tagRows, err := db.DB.Query(`
		SELECT DISTINCT unnest(tags) AS tag
		FROM logs
		ORDER BY tag
		LIMIT 200
	`)
	if err != nil {
		return nil, err
	}
	defer tagRows.Close()
	for tagRows.Next() {
		var t string
		if err := tagRows.Scan(&t); err == nil {
			result.Tags = append(result.Tags, t)
		}
	}

	// Get top services
	svcRows, err := db.DB.Query(`
		SELECT service_name
		FROM logs
		GROUP BY service_name
		ORDER BY COUNT(*) DESC
		LIMIT 50
	`)
	if err != nil {
		return nil, err
	}
	defer svcRows.Close()
	for svcRows.Next() {
		var s string
		if err := svcRows.Scan(&s); err == nil {
			result.Services = append(result.Services, s)
		}
	}

	acCache.data = result
	acCache.expiresAt = time.Now().Add(10 * time.Second)
	return result, nil
}

// GET /api/autocomplete?q=<query>
func Autocomplete(c *gin.Context) {
	q := strings.ToLower(strings.TrimSpace(c.Query("q")))

	all, err := getAutocompleteData()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	result := &models.AutocompleteResult{
		Tags:     []string{},
		Services: []string{},
	}

	if q == "" {
		// Return top 10 of each
		if len(all.Tags) > 10 {
			result.Tags = all.Tags[:10]
		} else {
			result.Tags = all.Tags
		}
		if len(all.Services) > 8 {
			result.Services = all.Services[:8]
		} else {
			result.Services = all.Services
		}
	} else {
		for _, t := range all.Tags {
			if strings.Contains(strings.ToLower(t), q) {
				result.Tags = append(result.Tags, t)
				if len(result.Tags) >= 8 {
					break
				}
			}
		}
		for _, s := range all.Services {
			if strings.Contains(strings.ToLower(s), q) {
				result.Services = append(result.Services, s)
				if len(result.Services) >= 6 {
					break
				}
			}
		}
	}

	c.JSON(http.StatusOK, result)
}

// GET /api/search?q=&level=&service=&tag=&page=&per_page=
func Search(c *gin.Context) {
	q := strings.TrimSpace(c.Query("q"))
	level := strings.TrimSpace(c.Query("level"))
	service := strings.TrimSpace(c.Query("service"))
	tag := strings.TrimSpace(c.Query("tag"))
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	perPage, _ := strconv.Atoi(c.DefaultQuery("per_page", "25"))

	if page < 1 {
		page = 1
	}
	if perPage < 1 || perPage > 100 {
		perPage = 25
	}
	offset := (page - 1) * perPage

	where := []string{"1=1"}
	args := []interface{}{}
	argIdx := 1

	if q != "" {
		where = append(where, fmt.Sprintf(
			"(to_tsvector('english', message) @@ plainto_tsquery('english', $%d) OR message ILIKE $%d)",
			argIdx, argIdx+1,
		))
		args = append(args, q, "%"+q+"%")
		argIdx += 2
	}
	if level != "" {
		where = append(where, fmt.Sprintf("log_level = $%d", argIdx))
		args = append(args, strings.ToUpper(level))
		argIdx++
	}
	if service != "" {
		where = append(where, fmt.Sprintf("service_name = $%d", argIdx))
		args = append(args, service)
		argIdx++
	}
	if tag != "" {
		where = append(where, fmt.Sprintf("$%d = ANY(tags)", argIdx))
		args = append(args, tag)
		argIdx++
	}

	whereClause := strings.Join(where, " AND ")

	// Count total
	var total int
	countArgs := make([]interface{}, len(args))
	copy(countArgs, args)
	countQ := fmt.Sprintf("SELECT COUNT(*) FROM logs WHERE %s", whereClause)
	if err := db.DB.QueryRow(countQ, countArgs...).Scan(&total); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	// Fetch page
	dataQ := fmt.Sprintf(`
		SELECT id, service_name, log_level, message, tags, metadata, created_at
		FROM logs
		WHERE %s
		ORDER BY created_at DESC
		LIMIT $%d OFFSET $%d
	`, whereClause, argIdx, argIdx+1)
	args = append(args, perPage, offset)

	rows, err := db.DB.Query(dataQ, args...)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()

	logs := []models.Log{}
	for rows.Next() {
		var l models.Log
		var tagsStr string
		var metaRaw sql.NullString
		if err := rows.Scan(&l.ID, &l.ServiceName, &l.LogLevel, &l.Message, &tagsStr, &metaRaw, &l.CreatedAt); err != nil {
			continue
		}
		l.Tags = parsePGArray(tagsStr)
		if metaRaw.Valid {
			l.Metadata = json.RawMessage(metaRaw.String)
		}
		logs = append(logs, l)
	}

	c.JSON(http.StatusOK, models.SearchResponse{
		Logs:    logs,
		Total:   total,
		Page:    page,
		PerPage: perPage,
	})
}

// GET /api/stats
func Stats(c *gin.Context) {
	levelRows, err := db.DB.Query(`
		SELECT log_level, COUNT(*) as cnt
		FROM logs
		WHERE created_at > NOW() - INTERVAL '24 hours'
		GROUP BY log_level
	`)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	defer levelRows.Close()

	levelCounts := map[string]int{"DEBUG": 0, "INFO": 0, "WARN": 0, "ERROR": 0, "FATAL": 0}
	for levelRows.Next() {
		var lvl string
		var cnt int
		if err := levelRows.Scan(&lvl, &cnt); err == nil {
			levelCounts[lvl] = cnt
		}
	}

	svcRows, err := db.DB.Query(`
		SELECT service_name, COUNT(*) as cnt
		FROM logs
		WHERE created_at > NOW() - INTERVAL '24 hours'
		GROUP BY service_name
		ORDER BY cnt DESC
		LIMIT 5
	`)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	defer svcRows.Close()

	var topServices []models.ServiceStat
	for svcRows.Next() {
		var s models.ServiceStat
		if err := svcRows.Scan(&s.ServiceName, &s.Count); err == nil {
			topServices = append(topServices, s)
		}
	}

	var total int
	db.DB.QueryRow("SELECT COUNT(*) FROM logs").Scan(&total)

	c.JSON(http.StatusOK, models.StatsResponse{
		LevelCounts:  levelCounts,
		TopServices:  topServices,
		TotalLogs:    total,
		RecentWindow: 24 * 60,
	})
}

// GET /api/health
func Health(c *gin.Context) {
	if err := db.DB.Ping(); err != nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"status": "unhealthy", "error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "ok", "time": time.Now()})
}

// ─── SSE: Server-Sent Events ──────────────────────────────────────────────────

var sseClients = struct {
	sync.RWMutex
	m map[string]chan models.Log
}{m: make(map[string]chan models.Log)}

func RegisterSSEClient(id string) chan models.Log {
	ch := make(chan models.Log, 20)
	sseClients.Lock()
	sseClients.m[id] = ch
	sseClients.Unlock()
	return ch
}

func UnregisterSSEClient(id string) {
	sseClients.Lock()
	if ch, ok := sseClients.m[id]; ok {
		close(ch)
		delete(sseClients.m, id)
	}
	sseClients.Unlock()
}

func BroadcastLog(l models.Log) {
	sseClients.RLock()
	defer sseClients.RUnlock()
	for _, ch := range sseClients.m {
		select {
		case ch <- l:
		default:
		}
	}
}

func StartSSEPoller() {
	var lastID int64
	// init lastID
	db.DB.QueryRow("SELECT COALESCE(MAX(id),0) FROM logs").Scan(&lastID)

	go func() {
		for {
			time.Sleep(2 * time.Second)
			rows, err := db.DB.Query(`
				SELECT id, service_name, log_level, message, tags, metadata, created_at
				FROM logs WHERE id > $1 ORDER BY id ASC LIMIT 20
			`, lastID)
			if err != nil {
				log.Printf("SSE poller error: %v", err)
				continue
			}
			for rows.Next() {
				var l models.Log
				var tagsStr string
				var metaRaw sql.NullString
				if err := rows.Scan(&l.ID, &l.ServiceName, &l.LogLevel, &l.Message, &tagsStr, &metaRaw, &l.CreatedAt); err != nil {
					continue
				}
				l.Tags = parsePGArray(tagsStr)
				if metaRaw.Valid {
					l.Metadata = json.RawMessage(metaRaw.String)
				}
				if l.ID > lastID {
					lastID = l.ID
				}
				BroadcastLog(l)
			}
			rows.Close()
		}
	}()
}

// GET /api/sse
func SSE(c *gin.Context) {
	id := fmt.Sprintf("%d", time.Now().UnixNano())
	ch := RegisterSSEClient(id)
	defer UnregisterSSEClient(id)

	c.Header("Content-Type", "text/event-stream")
	c.Header("Cache-Control", "no-cache")
	c.Header("Connection", "keep-alive")
	c.Header("X-Accel-Buffering", "no")

	c.SSEvent("connected", gin.H{"id": id})
	c.Writer.Flush()

	clientGone := c.Request.Context().Done()
	for {
		select {
		case <-clientGone:
			return
		case l, ok := <-ch:
			if !ok {
				return
			}
			data, _ := json.Marshal(l)
			fmt.Fprintf(c.Writer, "data: %s\n\n", data)
			c.Writer.Flush()
		}
	}
}

func parsePGArray(s string) []string {
	s = strings.TrimPrefix(s, "{")
	s = strings.TrimSuffix(s, "}")
	if s == "" {
		return []string{}
	}
	parts := strings.Split(s, ",")
	result := make([]string, 0, len(parts))
	for _, p := range parts {
		p = strings.TrimSpace(p)
		p = strings.Trim(p, `"`)
		if p != "" {
			result = append(result, p)
		}
	}
	return result
}
