package application

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"

	"github.com/google/uuid"

	assetsdb "github.com/cloud-shadow/platform/services/backend/internal/assets/infrastructure/assetsdb"
	"github.com/cloud-shadow/platform/services/backend/internal/config"
	identityapp "github.com/cloud-shadow/platform/services/backend/internal/identity/application"
)

var (
	ErrNotFound  = errors.New("asset not found")
	ErrForbidden = errors.New("asset forbidden")
)

type Delivery struct {
	Body      io.ReadCloser
	MediaType string
	ByteCount int64
	Internal  bool
}

type Service struct {
	queries *assetsdb.Queries
	config  config.Config
}

func NewService(database *sql.DB, cfg config.Config) *Service {
	return &Service{queries: assetsdb.New(database), config: cfg}
}

func (s *Service) Open(ctx context.Context, assetID uuid.UUID, profileCode string) (Delivery, error) {
	row, err := s.queries.GetRenditionLocation(ctx, assetsdb.GetRenditionLocationParams{AssetPublicID: assetID.String(), ProfileCode: profileCode})
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return Delivery{}, ErrNotFound
		}
		return Delivery{}, err
	}
	internal := row.AssetVisibility != "public" || row.LocationVisibility != "public"
	if internal && !s.canReadInternal(ctx) {
		return Delivery{}, ErrForbidden
	}
	root, ok := s.config.StorageRoots[row.RootConfigKey]
	if !ok || strings.TrimSpace(root) == "" {
		return Delivery{}, fmt.Errorf("storage root %q is not configured", row.RootConfigKey)
	}
	root, err = filepath.Abs(root)
	if err != nil {
		return Delivery{}, err
	}
	target, err := filepath.Abs(filepath.Join(root, filepath.FromSlash(row.StorageKey)))
	if err != nil {
		return Delivery{}, err
	}
	relative, err := filepath.Rel(root, target)
	if err != nil || relative == ".." || strings.HasPrefix(relative, ".."+string(filepath.Separator)) {
		return Delivery{}, ErrNotFound
	}
	file, err := os.Open(target)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return Delivery{}, ErrNotFound
		}
		return Delivery{}, err
	}
	return Delivery{Body: file, MediaType: row.MediaType, ByteCount: int64(row.ByteCount), Internal: internal}, nil
}

func (s *Service) canReadInternal(ctx context.Context) bool {
	if s.config.AllowsAnonymousInternalPreview() {
		return true
	}
	principal, ok := identityapp.PrincipalFromContext(ctx)
	return ok && principal.HasPermission("content.read.internal")
}
