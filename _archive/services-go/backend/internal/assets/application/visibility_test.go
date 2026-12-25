package application

import (
	"context"
	"testing"

	"github.com/cloud-shadow/platform/services/backend/internal/config"
	identityapp "github.com/cloud-shadow/platform/services/backend/internal/identity/application"
)

type principalContext struct {
	context.Context
	principal identityapp.Principal
}

func (c principalContext) Get(key string) (any, bool) {
	if key == "cloud-shadow.principal" {
		return c.principal, true
	}
	return nil, false
}

func TestInternalAssetAccessPolicy(t *testing.T) {
	preview := &Service{config: config.Config{ContentAccessMode: config.ContentAccessInternalPreview}}
	if !preview.canReadInternal(context.Background()) {
		t.Fatal("internal preview must allow anonymous internal assets")
	}

	release := &Service{config: config.Config{ContentAccessMode: config.ContentAccessPublicRelease}}
	if release.canReadInternal(context.Background()) {
		t.Fatal("public release must reject anonymous internal assets")
	}

	editor := principalContext{Context: context.Background(), principal: identityapp.Principal{Permissions: map[string]struct{}{"content.read.internal": {}}}}
	if !release.canReadInternal(editor) {
		t.Fatal("public release must allow an authorized editor to preview internal assets")
	}
}
