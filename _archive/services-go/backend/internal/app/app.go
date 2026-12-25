package app

import (
	"go.uber.org/fx"

	"github.com/cloud-shadow/platform/services/backend/internal/assets"
	"github.com/cloud-shadow/platform/services/backend/internal/config"
	"github.com/cloud-shadow/platform/services/backend/internal/identity"
	"github.com/cloud-shadow/platform/services/backend/internal/knowledge"
	"github.com/cloud-shadow/platform/services/backend/internal/platform"
)

func Options() fx.Option {
	return fx.Options(
		fx.Provide(config.Load),
		platform.Module,
		identity.Module,
		knowledge.Module,
		assets.Module,
	)
}

func New() *fx.App { return fx.New(Options()) }
