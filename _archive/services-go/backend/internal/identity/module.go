package identity

import (
	"go.uber.org/fx"

	"github.com/cloud-shadow/platform/services/backend/internal/identity/application"
	"github.com/cloud-shadow/platform/services/backend/internal/identity/domain"
	identityhttp "github.com/cloud-shadow/platform/services/backend/internal/identity/http"
)

var Module = fx.Module(
	"identity",
	fx.Provide(domain.NewTokenManager, application.NewMailer, application.NewService, application.NewAuthorizer, identityhttp.NewHandler),
	fx.Invoke(application.RegisterAuthenticationMiddleware, identityhttp.RegisterRoutes),
)
