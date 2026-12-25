package platform

import "go.uber.org/fx"

var Module = fx.Module(
	"platform",
	fx.Provide(NewDatabase, NewRouter, NewHTTPServer),
	fx.Invoke(RegisterPlatformRoutes, EnsureHTTPServerStarted),
)
