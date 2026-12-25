package config

import (
	"crypto/tls"
	"fmt"
	"net"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/go-sql-driver/mysql"
	"github.com/joho/godotenv"
)

type Config struct {
	Environment       string
	ContentAccessMode ContentAccessMode
	HTTPAddress       string
	TLSCertificate    string
	TLSPrivateKey     string
	WebBaseURL        string
	DatabaseDSN       string
	JWTSecret         string
	JWTIssuer         string
	JWTAudience       string
	SecureCookie      bool
	MailboxDirectory  string
	SMTPAddress       string
	SMTPUsername      string
	SMTPPassword      string
	SMTPFrom          string
	SMTPTLSMode       string
	StorageRoots      map[string]string
}

type ContentAccessMode string

const (
	ContentAccessInternalPreview ContentAccessMode = "internal_preview"
	ContentAccessPublicRelease   ContentAccessMode = "public_release"
)

func (c Config) AllowsAnonymousInternalPreview() bool {
	return c.ContentAccessMode == ContentAccessInternalPreview
}

func Load() (Config, error) {
	if environmentFile := strings.TrimSpace(os.Getenv("CLOUD_SHADOW_ENV_FILE")); environmentFile != "" {
		if err := godotenv.Load(environmentFile); err != nil {
			return Config{}, fmt.Errorf("load CLOUD_SHADOW_ENV_FILE: %w", err)
		}
	}

	environment := envOr("CLOUD_SHADOW_ENV", "local")
	repoRoot := discoverRepoRoot()
	password := os.Getenv("CLOUD_SHADOW_DB_PASSWORD")
	user := envOr("CLOUD_SHADOW_DB_USER", "root")
	host := envOr("CLOUD_SHADOW_DB_HOST", "127.0.0.1:3306")
	databaseName := envOr("CLOUD_SHADOW_DB_NAME", "cloud_shadow_v2")
	dsn := strings.TrimSpace(os.Getenv("CLOUD_SHADOW_DB_DSN"))
	if dsn == "" {
		databaseConfig := mysql.NewConfig()
		databaseConfig.User = user
		databaseConfig.Passwd = password
		databaseConfig.Net = "tcp"
		databaseConfig.Addr = host
		databaseConfig.DBName = databaseName
		databaseConfig.ParseTime = true
		databaseConfig.Loc = time.UTC
		databaseConfig.Collation = "utf8mb4_0900_ai_ci"
		databaseConfig.Params = map[string]string{"charset": "utf8mb4", "time_zone": "'+00:00'"}
		dsn = databaseConfig.FormatDSN()
	}
	parsedDSN, err := mysql.ParseDSN(dsn)
	if err != nil {
		return Config{}, fmt.Errorf("parse database DSN: %w", err)
	}
	parsedDSN.ParseTime = true
	parsedDSN.Loc = time.UTC
	if parsedDSN.Params == nil {
		parsedDSN.Params = make(map[string]string)
	}
	parsedDSN.Params["time_zone"] = "'+00:00'"
	dsn = parsedDSN.FormatDSN()

	secret := os.Getenv("CLOUD_SHADOW_JWT_SECRET")
	if secret == "" && environment == "local" {
		secret = "cloud-shadow-local-development-secret-only"
	}
	if len(secret) < 32 {
		return Config{}, fmt.Errorf("CLOUD_SHADOW_JWT_SECRET must contain at least 32 characters")
	}
	smtpAddress := strings.TrimSpace(os.Getenv("CLOUD_SHADOW_SMTP_ADDR"))
	smtpUsername := strings.TrimSpace(os.Getenv("CLOUD_SHADOW_SMTP_USERNAME"))
	smtpPassword := strings.TrimSpace(os.Getenv("CLOUD_SHADOW_SMTP_PASSWORD"))
	smtpFrom := strings.TrimSpace(os.Getenv("CLOUD_SHADOW_SMTP_FROM"))
	smtpTLSMode := strings.ToLower(envOr("CLOUD_SHADOW_SMTP_TLS_MODE", "starttls"))
	smtpConfigured := smtpAddress != "" || smtpUsername != "" || smtpPassword != "" || smtpFrom != ""
	if environment != "local" && !smtpConfigured {
		return Config{}, fmt.Errorf("SMTP must be configured outside the local environment")
	}
	if smtpConfigured {
		if smtpAddress == "" || smtpUsername == "" || smtpPassword == "" {
			return Config{}, fmt.Errorf("CLOUD_SHADOW_SMTP_ADDR, CLOUD_SHADOW_SMTP_USERNAME, and CLOUD_SHADOW_SMTP_PASSWORD must be configured together")
		}
		if _, _, err := net.SplitHostPort(smtpAddress); err != nil {
			return Config{}, fmt.Errorf("CLOUD_SHADOW_SMTP_ADDR must use host:port format: %w", err)
		}
		if smtpTLSMode != "implicit" && smtpTLSMode != "starttls" {
			return Config{}, fmt.Errorf("CLOUD_SHADOW_SMTP_TLS_MODE must be implicit or starttls")
		}
		if smtpFrom == "" {
			smtpFrom = smtpUsername
		}
	}

	contentAccessMode := ContentAccessPublicRelease
	if environment == "local" {
		contentAccessMode = ContentAccessInternalPreview
	}
	if raw := strings.TrimSpace(os.Getenv("CLOUD_SHADOW_CONTENT_ACCESS_MODE")); raw != "" {
		contentAccessMode = ContentAccessMode(strings.ToLower(raw))
	}
	if contentAccessMode != ContentAccessInternalPreview && contentAccessMode != ContentAccessPublicRelease {
		return Config{}, fmt.Errorf("CLOUD_SHADOW_CONTENT_ACCESS_MODE must be internal_preview or public_release")
	}
	if (environment == "public" || environment == "production") && contentAccessMode == ContentAccessInternalPreview {
		return Config{}, fmt.Errorf("internal_preview content access is forbidden in %s", environment)
	}

	assetStorageRoot := envOr("CLOUD_SHADOW_ASSET_STORAGE_ROOT", filepath.Join(repoRoot, "storage", "assets"))
	tlsCertificate := strings.TrimSpace(os.Getenv("CLOUD_SHADOW_TLS_CERT_FILE"))
	tlsPrivateKey := strings.TrimSpace(os.Getenv("CLOUD_SHADOW_TLS_KEY_FILE"))
	if (tlsCertificate == "") != (tlsPrivateKey == "") {
		return Config{}, fmt.Errorf("CLOUD_SHADOW_TLS_CERT_FILE and CLOUD_SHADOW_TLS_KEY_FILE must be configured together")
	}
	if tlsCertificate != "" {
		if _, err := tls.LoadX509KeyPair(tlsCertificate, tlsPrivateKey); err != nil {
			return Config{}, fmt.Errorf("load HTTPS certificate: %w", err)
		}
	}
	webBaseURL := strings.TrimRight(envOr("CLOUD_SHADOW_WEB_BASE_URL", "https://localhost:5174"), "/")
	parsedWebBaseURL, err := url.Parse(webBaseURL)
	localHTTP := environment == "local" && parsedWebBaseURL.Scheme == "http"
	if err != nil || (parsedWebBaseURL.Scheme != "https" && !localHTTP) || parsedWebBaseURL.Host == "" || parsedWebBaseURL.RawQuery != "" || parsedWebBaseURL.Fragment != "" {
		return Config{}, fmt.Errorf("CLOUD_SHADOW_WEB_BASE_URL must be an absolute HTTPS URL, or an HTTP URL in local mode, without query or fragment")
	}

	return Config{
		Environment:       environment,
		ContentAccessMode: contentAccessMode,
		HTTPAddress:       envOr("CLOUD_SHADOW_HTTP_ADDR", "127.0.0.1:8080"),
		TLSCertificate:    tlsCertificate,
		TLSPrivateKey:     tlsPrivateKey,
		WebBaseURL:        webBaseURL,
		DatabaseDSN:       dsn,
		JWTSecret:         secret,
		JWTIssuer:         envOr("CLOUD_SHADOW_JWT_ISSUER", "cloud-shadow-api"),
		JWTAudience:       envOr("CLOUD_SHADOW_JWT_AUDIENCE", "cloud-shadow-web"),
		SecureCookie:      environment != "local" || tlsCertificate != "" || parsedWebBaseURL.Scheme == "https",
		MailboxDirectory:  envOr("CLOUD_SHADOW_MAILBOX_DIR", filepath.Join(repoRoot, "services", "backend", ".local", "mailbox")),
		SMTPAddress:       smtpAddress,
		SMTPUsername:      smtpUsername,
		SMTPPassword:      smtpPassword,
		SMTPFrom:          smtpFrom,
		SMTPTLSMode:       smtpTLSMode,
		StorageRoots: map[string]string{
			"CLOUD_SHADOW_ASSET_STORAGE_ROOT": assetStorageRoot,
		},
	}, nil
}

func envOr(key, fallback string) string {
	if value := strings.TrimSpace(os.Getenv(key)); value != "" {
		return value
	}
	return fallback
}

func discoverRepoRoot() string {
	current, err := os.Getwd()
	if err != nil {
		return "."
	}
	for dir := current; ; dir = filepath.Dir(dir) {
		if _, err := os.Stat(filepath.Join(dir, ".git")); err == nil {
			return dir
		}
		parent := filepath.Dir(dir)
		if parent == dir {
			return current
		}
	}
}

func RedactedDatabaseAddress(dsn string) string {
	if parsed, err := url.Parse("mysql://" + dsn); err == nil && parsed.Host != "" {
		return parsed.Host
	}
	return "configured MySQL"
}
