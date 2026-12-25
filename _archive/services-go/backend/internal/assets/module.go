package assets

import (
	"go.uber.org/fx"

	"github.com/cloud-shadow/platform/services/backend/internal/assets/application"
	assetshttp "github.com/cloud-shadow/platform/services/backend/internal/assets/http"
)

var Module = fx.Module("assets", fx.Provide(application.NewService, assetshttp.NewHandler), fx.Invoke(assetshttp.RegisterRoutes))
