package models

import (
	"encoding/json"
	"time"
)

type LogLevel string

const (
	LevelDebug LogLevel = "DEBUG"
	LevelInfo  LogLevel = "INFO"
	LevelWarn  LogLevel = "WARN"
	LevelError LogLevel = "ERROR"
	LevelFatal LogLevel = "FATAL"
)

type Log struct {
	ID          int64           `json:"id"`
	ServiceName string          `json:"service_name"`
	LogLevel    LogLevel        `json:"log_level"`
	Message     string          `json:"message"`
	Tags        []string        `json:"tags"`
	Metadata    json.RawMessage `json:"metadata,omitempty"`
	CreatedAt   time.Time       `json:"created_at"`
}

type AutocompleteResult struct {
	Tags     []string `json:"tags"`
	Services []string `json:"services"`
}

type SearchResponse struct {
	Logs    []Log `json:"logs"`
	Total   int   `json:"total"`
	Page    int   `json:"page"`
	PerPage int   `json:"per_page"`
}

type StatsResponse struct {
	LevelCounts  map[string]int `json:"level_counts"`
	TopServices  []ServiceStat  `json:"top_services"`
	TotalLogs    int            `json:"total_logs"`
	RecentWindow int            `json:"recent_window_minutes"`
}

type ServiceStat struct {
	ServiceName string `json:"service_name"`
	Count       int    `json:"count"`
}
