package domain

import (
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/cloud-shadow/platform/services/backend/internal/config"
)

func TestAccessTokenRoundTrip(t *testing.T) {
	manager := NewTokenManager(config.Config{JWTSecret: "01234567890123456789012345678901", JWTIssuer: "issuer", JWTAudience: "audience"})
	userID := uuid.New()
	sessionID := uuid.New()
	token, err := manager.Issue(userID, sessionID, time.Now())
	if err != nil {
		t.Fatal(err)
	}
	claims, err := manager.Parse(token)
	if err != nil {
		t.Fatal(err)
	}
	if claims.Subject != userID.String() || claims.SessionID != sessionID.String() {
		t.Fatal("token claims did not round trip")
	}
}
