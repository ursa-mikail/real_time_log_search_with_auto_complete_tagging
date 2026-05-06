package main

import (
	"log"
	"os"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	"logforge/internal/db"
	"logforge/internal/handlers"
)

func main() {
	if err := db.Connect(); err != nil {
		log.Fatalf("DB connect failed: %v", err)
	}
	log.Println("✅ Connected to PostgreSQL")

	if err := db.Migrate(); err != nil {
		log.Fatalf("Migration failed: %v", err)
	}
	log.Println("✅ Schema migrated")

	if os.Getenv("SEED_DB") == "true" {
		if err := db.Seed(); err != nil {
			log.Printf("Seed warning: %v", err)
		}
	}

	db.StartLiveSimulator()
	handlers.StartSSEPoller()

	r := gin.Default()

	r.Use(cors.New(cors.Config{
		AllowOrigins:     []string{"*"},
		AllowMethods:     []string{"GET", "POST", "OPTIONS"},
		AllowHeaders:     []string{"*"},
		AllowCredentials: false,
	}))

	api := r.Group("/api")
	{
		api.GET("/health", handlers.Health)
		api.GET("/autocomplete", handlers.Autocomplete)
		api.GET("/search", handlers.Search)
		api.GET("/stats", handlers.Stats)
		api.GET("/sse", handlers.SSE)
	}

	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	log.Printf("🚀 LogForge backend running on :%s", port)
	if err := r.Run(":" + port); err != nil {
		log.Fatalf("Server error: %v", err)
	}
}
