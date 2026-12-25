package application

import (
	"context"
	"errors"
	"testing"

	"github.com/cloud-shadow/platform/services/backend/internal/config"
)

func TestAuthorizeVisibilityAllowsAnonymousInternalPreview(t *testing.T) {
	service := &Service{config: config.Config{ContentAccessMode: config.ContentAccessInternalPreview}}

	if err := service.AuthorizeVisibility(context.Background(), "internal"); err != nil {
		t.Fatalf("AuthorizeVisibility() error = %v, want anonymous internal preview access", err)
	}
}

func TestAuthorizeVisibilityRejectsAnonymousInternalContentInPublicRelease(t *testing.T) {
	service := &Service{config: config.Config{ContentAccessMode: config.ContentAccessPublicRelease}}

	if err := service.AuthorizeVisibility(context.Background(), "internal"); !errors.Is(err, ErrForbidden) {
		t.Fatalf("AuthorizeVisibility() error = %v, want ErrForbidden", err)
	}
}

func TestAuthorizeVisibilityAlwaysAllowsPublicProjection(t *testing.T) {
	service := &Service{config: config.Config{ContentAccessMode: config.ContentAccessPublicRelease}}

	if err := service.AuthorizeVisibility(context.Background(), "public"); err != nil {
		t.Fatalf("AuthorizeVisibility() error = %v, want public access", err)
	}
}
