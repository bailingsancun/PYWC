package platform

import (
	"context"
	"database/sql"
	"errors"
	"log/slog"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"go.uber.org/fx"

	"github.com/cloud-shadow/platform/services/backend/internal/config"
	"github.com/cloud-shadow/platform/services/backend/internal/platform/httpx"
)

type Router struct{ *gin.Engine }

func NewRouter(cfg config.Config) Router {
	if cfg.Environment != "local" {
		gin.SetMode(gin.ReleaseMode)
	}
	engine := gin.New()
	engine.ContextWithFallback = true
	engine.Use(gin.Recovery(), requestContextMiddleware())
	return Router{Engine: engine}
}

func requestContextMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		traceID := c.GetHeader("X-Request-ID")
		if traceID == "" || len(traceID) > 96 {
			traceID = uuid.NewString()
		}
		ctx := httpx.WithRequest(c.Request.Context(), c.Request, traceID)
		c.Request = c.Request.WithContext(ctx)
		c.Set(httpx.TraceKey, traceID)
		c.Set(httpx.RequestKey, c.Request)
		c.Header("X-Request-ID", traceID)
		c.Next()
	}
}

func RegisterPlatformRoutes(router Router, db *sql.DB) {
	router.GET("/healthz", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"status": "ok"})
	})
	router.GET("/readyz", func(c *gin.Context) {
		ctx, cancel := context.WithTimeout(c.Request.Context(), 2*time.Second)
		defer cancel()
		if err := db.PingContext(ctx); err != nil {
			c.JSON(http.StatusServiceUnavailable, gin.H{"status": "not-ready", "traceId": httpx.TraceID(c.Request.Context())})
			return
		}
		c.JSON(http.StatusOK, gin.H{"status": "ready"})
	})
	router.NoRoute(func(c *gin.Context) {
		httpx.WriteProblem(c, http.StatusNotFound, "route.not_found", "未找到接口", "请求的 API 路径不存在")
	})
}

func NewHTTPServer(lifecycle fx.Lifecycle, cfg config.Config, router Router) *http.Server {
	server := &http.Server{
		Addr:              cfg.HTTPAddress,
		Handler:           router,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       60 * time.Second,
	}
	lifecycle.Append(fx.Hook{
		OnStart: func(context.Context) error {
			go func() {
				scheme := "http"
				serve := server.ListenAndServe
				if cfg.TLSCertificate != "" {
					scheme = "https"
					serve = func() error {
						return server.ListenAndServeTLS(cfg.TLSCertificate, cfg.TLSPrivateKey)
					}
				}
				slog.Info("api listening", "address", cfg.HTTPAddress, "scheme", scheme, "environment", cfg.Environment)
				if err := serve(); err != nil && !errors.Is(err, http.ErrServerClosed) {
					slog.Error("api server stopped", "error", err)
				}
			}()
			return nil
		},
		OnStop: func(ctx context.Context) error { return server.Shutdown(ctx) },
	})
	return server
}

func EnsureHTTPServerStarted(*http.Server) {}
