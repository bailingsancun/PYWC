package config

import (
	"crypto/x509"
	"encoding/pem"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/go-sql-driver/mysql"
)

func TestLoadRejectsIncompleteTLSConfiguration(t *testing.T) {
	t.Setenv("CLOUD_SHADOW_ENV", "local")
	t.Setenv("CLOUD_SHADOW_TLS_CERT_FILE", "certificate.pem")
	t.Setenv("CLOUD_SHADOW_TLS_KEY_FILE", "")

	_, err := Load()
	if err == nil || !strings.Contains(err.Error(), "must be configured together") {
		t.Fatalf("Load() error = %v, want incomplete TLS configuration error", err)
	}
}

func TestLoadAcceptsHTTPWebBaseURLInLocalMode(t *testing.T) {
	t.Setenv("CLOUD_SHADOW_ENV", "local")
	t.Setenv("CLOUD_SHADOW_WEB_BASE_URL", "http://localhost:5174")

	configuration, err := Load()
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}
	if configuration.SecureCookie {
		t.Fatal("SecureCookie = true, want false for local HTTP")
	}
}

func TestLoadRejectsHTTPWebBaseURLOutsideLocalMode(t *testing.T) {
	t.Setenv("CLOUD_SHADOW_ENV", "preview")
	t.Setenv("CLOUD_SHADOW_WEB_BASE_URL", "http://localhost:5174")
	t.Setenv("CLOUD_SHADOW_JWT_SECRET", "preview-secret-must-have-at-least-32-characters")
	t.Setenv("CLOUD_SHADOW_SMTP_ADDR", "smtp.example.test:587")
	t.Setenv("CLOUD_SHADOW_SMTP_USERNAME", "preview@example.test")
	t.Setenv("CLOUD_SHADOW_SMTP_PASSWORD", "preview-password")

	_, err := Load()
	if err == nil || !strings.Contains(err.Error(), "absolute HTTPS URL") {
		t.Fatalf("Load() error = %v, want HTTPS web base URL error", err)
	}
}

func TestLoadEnablesSecureCookieForLocalTLS(t *testing.T) {
	server := httptest.NewTLSServer(http.HandlerFunc(func(http.ResponseWriter, *http.Request) {}))
	t.Cleanup(server.Close)

	directory := t.TempDir()
	certificateFile := filepath.Join(directory, "certificate.pem")
	privateKeyFile := filepath.Join(directory, "private-key.pem")
	certificate := server.TLS.Certificates[0]
	privateKey, err := x509.MarshalPKCS8PrivateKey(certificate.PrivateKey)
	if err != nil {
		t.Fatalf("marshal private key: %v", err)
	}
	if err := os.WriteFile(certificateFile, pem.EncodeToMemory(&pem.Block{Type: "CERTIFICATE", Bytes: certificate.Certificate[0]}), 0o600); err != nil {
		t.Fatalf("write certificate: %v", err)
	}
	if err := os.WriteFile(privateKeyFile, pem.EncodeToMemory(&pem.Block{Type: "PRIVATE KEY", Bytes: privateKey}), 0o600); err != nil {
		t.Fatalf("write private key: %v", err)
	}

	t.Setenv("CLOUD_SHADOW_ENV", "local")
	t.Setenv("CLOUD_SHADOW_TLS_CERT_FILE", certificateFile)
	t.Setenv("CLOUD_SHADOW_TLS_KEY_FILE", privateKeyFile)

	configuration, err := Load()
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}
	if !configuration.SecureCookie {
		t.Fatal("SecureCookie = false, want true when local TLS is configured")
	}
}

func TestLoadEnablesSecureCookieBehindHTTPSReverseProxy(t *testing.T) {
	t.Setenv("CLOUD_SHADOW_ENV", "local")
	t.Setenv("CLOUD_SHADOW_TLS_CERT_FILE", "")
	t.Setenv("CLOUD_SHADOW_TLS_KEY_FILE", "")
	t.Setenv("CLOUD_SHADOW_WEB_BASE_URL", "https://192.0.2.10")

	configuration, err := Load()
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}
	if !configuration.SecureCookie {
		t.Fatal("SecureCookie = false, want true behind the HTTPS reverse proxy")
	}
}

func TestLoadAccepts163ImplicitTLSConfiguration(t *testing.T) {
	t.Setenv("CLOUD_SHADOW_ENV", "local")
	t.Setenv("CLOUD_SHADOW_SMTP_ADDR", "smtp.163.com:465")
	t.Setenv("CLOUD_SHADOW_SMTP_USERNAME", "member@163.com")
	t.Setenv("CLOUD_SHADOW_SMTP_PASSWORD", "client-authorization-code")
	t.Setenv("CLOUD_SHADOW_SMTP_FROM", "")
	t.Setenv("CLOUD_SHADOW_SMTP_TLS_MODE", "implicit")

	configuration, err := Load()
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}
	if configuration.SMTPFrom != "member@163.com" || configuration.SMTPTLSMode != "implicit" {
		t.Fatalf("SMTP configuration = from %q, mode %q", configuration.SMTPFrom, configuration.SMTPTLSMode)
	}
}

func TestLoadRejectsIncompleteSMTPConfiguration(t *testing.T) {
	t.Setenv("CLOUD_SHADOW_ENV", "local")
	t.Setenv("CLOUD_SHADOW_SMTP_ADDR", "smtp.163.com:465")
	t.Setenv("CLOUD_SHADOW_SMTP_USERNAME", "member@163.com")
	t.Setenv("CLOUD_SHADOW_SMTP_PASSWORD", "")
	t.Setenv("CLOUD_SHADOW_SMTP_FROM", "")

	_, err := Load()
	if err == nil || !strings.Contains(err.Error(), "must be configured together") {
		t.Fatalf("Load() error = %v, want incomplete SMTP configuration error", err)
	}
}

func TestLoadDefaultsToInternalPreviewLocally(t *testing.T) {
	t.Setenv("CLOUD_SHADOW_ENV", "local")
	t.Setenv("CLOUD_SHADOW_CONTENT_ACCESS_MODE", "")
	t.Setenv("CLOUD_SHADOW_SMTP_ADDR", "")
	t.Setenv("CLOUD_SHADOW_SMTP_USERNAME", "")
	t.Setenv("CLOUD_SHADOW_SMTP_PASSWORD", "")
	t.Setenv("CLOUD_SHADOW_SMTP_FROM", "")

	configuration, err := Load()
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}
	if configuration.ContentAccessMode != ContentAccessInternalPreview || !configuration.AllowsAnonymousInternalPreview() {
		t.Fatalf("ContentAccessMode = %q, want %q", configuration.ContentAccessMode, ContentAccessInternalPreview)
	}
}

func TestLoadForcesUTCForDatabaseConnections(t *testing.T) {
	t.Setenv("CLOUD_SHADOW_ENV", "local")
	t.Setenv("CLOUD_SHADOW_DB_DSN", "member:secret@tcp(127.0.0.1:3306)/cloud_shadow_v2?parseTime=false&loc=Local&time_zone=%27%2B08%3A00%27")

	configuration, err := Load()
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}
	parsed, err := mysql.ParseDSN(configuration.DatabaseDSN)
	if err != nil {
		t.Fatalf("parse normalized DSN: %v", err)
	}
	if !parsed.ParseTime || parsed.Loc.String() != time.UTC.String() {
		t.Fatalf("database time parsing = parseTime %v, location %q; want UTC", parsed.ParseTime, parsed.Loc)
	}
	if parsed.Params["time_zone"] != "'+00:00'" {
		t.Fatalf("database session time_zone = %q, want UTC", parsed.Params["time_zone"])
	}
	if !parsed.AllowNativePasswords {
		t.Fatal("AllowNativePasswords = false, want MySQL driver secure default")
	}
}

func TestLoadUsesOnlyCanonicalAssetStorageRoot(t *testing.T) {
	expected := filepath.Join(t.TempDir(), "assets")
	t.Setenv("CLOUD_SHADOW_ENV", "local")
	t.Setenv("CLOUD_SHADOW_ASSET_STORAGE_ROOT", expected)
	t.Setenv("CLOUD_SHADOW_SMTP_ADDR", "")
	t.Setenv("CLOUD_SHADOW_SMTP_USERNAME", "")
	t.Setenv("CLOUD_SHADOW_SMTP_PASSWORD", "")
	t.Setenv("CLOUD_SHADOW_SMTP_FROM", "")

	configuration, err := Load()
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}
	if len(configuration.StorageRoots) != 1 || configuration.StorageRoots["CLOUD_SHADOW_ASSET_STORAGE_ROOT"] != expected {
		t.Fatalf("StorageRoots = %#v, want only canonical root %q", configuration.StorageRoots, expected)
	}
}

func TestLoadRejectsInternalPreviewForPublicEnvironment(t *testing.T) {
	configurePublicEnvironment(t)
	t.Setenv("CLOUD_SHADOW_CONTENT_ACCESS_MODE", "internal_preview")

	_, err := Load()
	if err == nil || !strings.Contains(err.Error(), "internal_preview content access is forbidden") {
		t.Fatalf("Load() error = %v, want unsafe public preview error", err)
	}
}

func TestLoadAcceptsPublicReleaseMode(t *testing.T) {
	configurePublicEnvironment(t)
	t.Setenv("CLOUD_SHADOW_CONTENT_ACCESS_MODE", "public_release")

	configuration, err := Load()
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}
	if configuration.ContentAccessMode != ContentAccessPublicRelease || configuration.AllowsAnonymousInternalPreview() {
		t.Fatalf("ContentAccessMode = %q, want %q", configuration.ContentAccessMode, ContentAccessPublicRelease)
	}
}

func TestLoadRejectsUnknownContentAccessMode(t *testing.T) {
	t.Setenv("CLOUD_SHADOW_ENV", "local")
	t.Setenv("CLOUD_SHADOW_CONTENT_ACCESS_MODE", "preview_everything")

	_, err := Load()
	if err == nil || !strings.Contains(err.Error(), "must be internal_preview or public_release") {
		t.Fatalf("Load() error = %v, want content access mode validation error", err)
	}
}

func configurePublicEnvironment(t *testing.T) {
	t.Helper()
	t.Setenv("CLOUD_SHADOW_ENV", "public")
	t.Setenv("CLOUD_SHADOW_JWT_SECRET", "01234567890123456789012345678901")
	t.Setenv("CLOUD_SHADOW_SMTP_ADDR", "smtp.example.com:465")
	t.Setenv("CLOUD_SHADOW_SMTP_USERNAME", "mailer@example.com")
	t.Setenv("CLOUD_SHADOW_SMTP_PASSWORD", "authorization-code")
	t.Setenv("CLOUD_SHADOW_SMTP_FROM", "mailer@example.com")
	t.Setenv("CLOUD_SHADOW_SMTP_TLS_MODE", "implicit")
}
