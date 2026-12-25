package identityhttp

import (
	"net/http/httptest"
	"testing"
)

func TestClientIPTrustsNginxRealIPFromLoopback(t *testing.T) {
	request := httptest.NewRequest("POST", "/api/v2/sessions", nil)
	request.RemoteAddr = "127.0.0.1:53210"
	request.Header.Set("X-Real-IP", "192.0.2.42")

	if got := clientIP(request); got != "192.0.2.42" {
		t.Fatalf("clientIP() = %q, want Nginx client address", got)
	}
}

func TestClientIPIgnoresForwardedHeaderFromNonLoopbackPeer(t *testing.T) {
	request := httptest.NewRequest("POST", "/api/v2/sessions", nil)
	request.RemoteAddr = "192.0.2.10:53210"
	request.Header.Set("X-Real-IP", "198.51.100.8")

	if got := clientIP(request); got != "192.0.2.10" {
		t.Fatalf("clientIP() = %q, want direct peer address", got)
	}
}
