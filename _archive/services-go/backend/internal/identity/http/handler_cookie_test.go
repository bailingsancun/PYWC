package identityhttp

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/cloud-shadow/platform/services/backend/internal/config"
)

func TestRenewUnauthorizedClearsRefreshCookie(t *testing.T) {
	handler := &Handler{config: config.Config{SecureCookie: true}}
	recorder := httptest.NewRecorder()

	if err := handler.renewUnauthorized(context.Background()).VisitRenewSessionResponse(recorder); err != nil {
		t.Fatalf("write renewal response: %v", err)
	}
	response := recorder.Result()
	t.Cleanup(func() { _ = response.Body.Close() })
	if response.StatusCode != http.StatusUnauthorized {
		t.Fatalf("status = %d, want %d", response.StatusCode, http.StatusUnauthorized)
	}
	setCookie := response.Header.Get("Set-Cookie")
	for _, expected := range []string{
		refreshCookieName + "=",
		"Path=/api/v2/session-renewals",
		"Max-Age=0",
		"HttpOnly",
		"Secure",
		"SameSite=Lax",
	} {
		if !strings.Contains(setCookie, expected) {
			t.Fatalf("Set-Cookie = %q, want %q", setCookie, expected)
		}
	}
}
