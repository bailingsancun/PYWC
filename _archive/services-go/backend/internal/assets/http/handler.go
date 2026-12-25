package assetshttp

import (
	"context"
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"

	assetsapp "github.com/cloud-shadow/platform/services/backend/internal/assets/application"
	assetsapi "github.com/cloud-shadow/platform/services/backend/internal/gen/assetsapi"
	identityapp "github.com/cloud-shadow/platform/services/backend/internal/identity/application"
	"github.com/cloud-shadow/platform/services/backend/internal/platform"
	"github.com/cloud-shadow/platform/services/backend/internal/platform/httpx"
)

type Handler struct{ service *assetsapp.Service }

func NewHandler(service *assetsapp.Service) *Handler { return &Handler{service: service} }

func RegisterRoutes(router platform.Router, handler *Handler) {
	strict := assetsapi.NewStrictHandlerWithOptions(handler, nil, assetsapi.StrictGinServerOptions{
		RequestErrorHandlerFunc: func(c *gin.Context, _ error) {
			httpx.WriteProblem(c, http.StatusBadRequest, "request.invalid", "素材地址有误", "请检查素材和派生规格标识")
		},
		HandlerErrorFunc: httpx.WriteInternalError,
	})
	assetsapi.RegisterHandlersWithOptions(router, strict, assetsapi.GinServerOptions{BaseURL: "/api/v2"})
}

func (h *Handler) GetAssetRendition(ctx context.Context, request assetsapi.GetAssetRenditionRequestObject) (assetsapi.GetAssetRenditionResponseObject, error) {
	delivery, err := h.service.Open(ctx, request.AssetId, request.ProfileCode)
	if errors.Is(err, assetsapp.ErrForbidden) {
		if _, ok := identityapp.PrincipalFromContext(ctx); !ok {
			return assetsapi.GetAssetRendition401ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse: assetsapi.ProblemApplicationProblemPlusJSONResponse(problem(ctx, 401, "auth.required", "需要登录", "该素材仅供内部预览"))}, nil
		}
		return assetsapi.GetAssetRendition403ApplicationProblemPlusJSONResponse(problem(ctx, 403, "asset.forbidden", "无权读取素材", "当前账号没有内部素材读取权限")), nil
	}
	if errors.Is(err, assetsapp.ErrNotFound) {
		return assetsapi.GetAssetRendition404ApplicationProblemPlusJSONResponse(problem(ctx, 404, "asset.not_found", "未找到素材", "素材文件不存在或当前不可用")), nil
	}
	if err != nil {
		return nil, err
	}
	cache := "public, max-age=3600"
	robots := "index, follow"
	if delivery.Internal {
		cache = "private, no-store"
		robots = "noindex, nofollow"
	}
	return assetsapi.GetAssetRendition200ImageResponse{
		Body: delivery.Body, ContentType: delivery.MediaType, ContentLength: delivery.ByteCount,
		Headers: assetsapi.GetAssetRendition200ResponseHeaders{CacheControl: &cache, XRobotsTag: &robots},
	}, nil
}

func problem(ctx context.Context, status int, code, title, detail string) assetsapi.Problem {
	value := httpx.NewProblem(ctx, status, code, title, detail)
	return assetsapi.Problem{Type: value.Type, Title: value.Title, Status: value.Status, Detail: &value.Detail, Code: value.Code, TraceId: value.TraceID}
}
