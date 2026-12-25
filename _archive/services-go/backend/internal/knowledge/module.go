package knowledge

import (
	"go.uber.org/fx"

	"github.com/cloud-shadow/platform/services/backend/internal/knowledge/application"
	knowledgehttp "github.com/cloud-shadow/platform/services/backend/internal/knowledge/http"
)

var Module = fx.Module("knowledge", fx.Provide(application.NewService, knowledgehttp.NewHandler), fx.Invoke(knowledgehttp.RegisterRoutes))
