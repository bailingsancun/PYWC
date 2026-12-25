package knowledgehttp

import (
	"context"
	"errors"

	"github.com/gin-gonic/gin"

	knowledgeapi "github.com/cloud-shadow/platform/services/backend/internal/gen/knowledgeapi"
	identityapp "github.com/cloud-shadow/platform/services/backend/internal/identity/application"
	knowledgeapp "github.com/cloud-shadow/platform/services/backend/internal/knowledge/application"
	"github.com/cloud-shadow/platform/services/backend/internal/platform"
	"github.com/cloud-shadow/platform/services/backend/internal/platform/httpx"
)

type Handler struct{ service *knowledgeapp.Service }

func NewHandler(service *knowledgeapp.Service) *Handler { return &Handler{service: service} }

func RegisterRoutes(router platform.Router, handler *Handler) {
	strict := knowledgeapi.NewStrictHandlerWithOptions(handler, nil, knowledgeapi.StrictGinServerOptions{
		RequestErrorHandlerFunc: func(c *gin.Context, _ error) {
			httpx.WriteProblem(c, 400, "request.invalid", "查询参数有误", "请检查筛选、排序和分页参数")
		},
		HandlerErrorFunc: httpx.WriteInternalError,
	})
	knowledgeapi.RegisterHandlersWithOptions(router, strict, knowledgeapi.GinServerOptions{BaseURL: "/api/v2"})
}

func (h *Handler) GetContentDiscovery(ctx context.Context, request knowledgeapi.GetContentDiscoveryRequestObject) (knowledgeapi.GetContentDiscoveryResponseObject, error) {
	visibility := visibilityValue(request.Params.Visibility)
	discovery, err := h.service.Discovery(ctx, visibility)
	if errors.Is(err, knowledgeapp.ErrForbidden) {
		return discoveryAccessDenied(ctx), nil
	}
	if err != nil {
		return nil, err
	}
	cache, robots := responsePolicy(visibility)
	return knowledgeapi.GetContentDiscovery200JSONResponse{Body: discovery, Headers: knowledgeapi.GetContentDiscovery200ResponseHeaders{CacheControl: &cache, XRobotsTag: &robots}}, nil
}

func (h *Handler) ListCulturalEntities(ctx context.Context, request knowledgeapi.ListCulturalEntitiesRequestObject) (knowledgeapi.ListCulturalEntitiesResponseObject, error) {
	params := request.Params
	options := knowledgeapp.ListOptions{Page: 1, PageSize: 12, Sort: "name", Visibility: "public"}
	if params.Type != nil {
		options.Type = string(*params.Type)
	}
	if params.Q != nil {
		options.Query = *params.Q
	}
	if params.PlaceCode != nil {
		options.PlaceCode = *params.PlaceCode
	}
	if params.TraditionCode != nil {
		options.TraditionCode = *params.TraditionCode
	}
	if params.PeriodCode != nil {
		options.PeriodCode = *params.PeriodCode
	}
	if params.Page != nil {
		options.Page = *params.Page
	}
	if params.PageSize != nil {
		options.PageSize = *params.PageSize
	}
	if params.Sort != nil {
		options.Sort = string(*params.Sort)
	}
	if params.Visibility != nil {
		options.Visibility = string(*params.Visibility)
	}
	if len([]rune(options.Query)) > 128 || options.Page < 1 || options.PageSize < 1 || options.PageSize > 50 {
		return listBadRequest(ctx), nil
	}
	page, err := h.service.List(ctx, options)
	if errors.Is(err, knowledgeapp.ErrForbidden) {
		return listAccessDenied(ctx), nil
	}
	if err != nil {
		return nil, err
	}
	cache, robots := responsePolicy(options.Visibility)
	return knowledgeapi.ListCulturalEntities200JSONResponse{Body: page, Headers: knowledgeapi.ListCulturalEntities200ResponseHeaders{CacheControl: &cache, XRobotsTag: &robots}}, nil
}

func (h *Handler) GetCulturalEntity(ctx context.Context, request knowledgeapi.GetCulturalEntityRequestObject) (knowledgeapi.GetCulturalEntityResponseObject, error) {
	visibility := entityVisibilityValue(request.Params.Visibility)
	entity, err := h.service.Get(ctx, request.EntityId, visibility)
	if errors.Is(err, knowledgeapp.ErrForbidden) {
		return entityAccessDenied(ctx), nil
	}
	if errors.Is(err, knowledgeapp.ErrNotFound) {
		return knowledgeapi.GetCulturalEntity404ApplicationProblemPlusJSONResponse(problem(ctx, 404, "content.not_found", "未找到档案", "该档案不存在或当前不可见")), nil
	}
	if err != nil {
		return nil, err
	}
	cache, robots := responsePolicy(visibility)
	return knowledgeapi.GetCulturalEntity200JSONResponse{Body: entity, Headers: knowledgeapi.GetCulturalEntity200ResponseHeaders{CacheControl: &cache, XRobotsTag: &robots}}, nil
}

func (h *Handler) ListCulturalEntityRelations(ctx context.Context, request knowledgeapi.ListCulturalEntityRelationsRequestObject) (knowledgeapi.ListCulturalEntityRelationsResponseObject, error) {
	visibility := relationVisibilityValue(request.Params.Visibility)
	relations, err := h.service.Relations(ctx, request.EntityId, visibility)
	if errors.Is(err, knowledgeapp.ErrForbidden) {
		return relationsAccessDenied(ctx), nil
	}
	if errors.Is(err, knowledgeapp.ErrNotFound) {
		return knowledgeapi.ListCulturalEntityRelations404ApplicationProblemPlusJSONResponse(problem(ctx, 404, "content.not_found", "未找到档案", "该档案不存在或当前不可见")), nil
	}
	if err != nil {
		return nil, err
	}
	cache, robots := responsePolicy(visibility)
	response := knowledgeapi.ListCulturalEntityRelations200JSONResponse{Headers: knowledgeapi.ListCulturalEntityRelations200ResponseHeaders{CacheControl: &cache, XRobotsTag: &robots}}
	response.Body.Items = relations
	return response, nil
}

func responsePolicy(visibility string) (string, string) {
	if visibility == "internal" {
		return "private, no-store", "noindex, nofollow"
	}
	return "public, max-age=60", "index, follow"
}

func visibilityValue(value *knowledgeapi.GetContentDiscoveryParamsVisibility) string {
	if value == nil {
		return "public"
	}
	return string(*value)
}
func entityVisibilityValue(value *knowledgeapi.GetCulturalEntityParamsVisibility) string {
	if value == nil {
		return "public"
	}
	return string(*value)
}
func relationVisibilityValue(value *knowledgeapi.ListCulturalEntityRelationsParamsVisibility) string {
	if value == nil {
		return "public"
	}
	return string(*value)
}

func problem(ctx context.Context, status int, code, title, detail string) knowledgeapi.Problem {
	value := httpx.NewProblem(ctx, status, code, title, detail)
	return knowledgeapi.Problem{Type: value.Type, Title: value.Title, Status: value.Status, Detail: &value.Detail, Code: value.Code, TraceId: value.TraceID}
}

func isAuthenticated(ctx context.Context) bool {
	_, ok := identityapp.PrincipalFromContext(ctx)
	return ok
}

func discoveryAccessDenied(ctx context.Context) knowledgeapi.GetContentDiscoveryResponseObject {
	if !isAuthenticated(ctx) {
		return knowledgeapi.GetContentDiscovery401ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse: knowledgeapi.ProblemApplicationProblemPlusJSONResponse(problem(ctx, 401, "auth.required", "需要登录", "内部预览需要登录"))}
	}
	return knowledgeapi.GetContentDiscovery403ApplicationProblemPlusJSONResponse(problem(ctx, 403, "content.internal_forbidden", "无权预览", "当前账号没有内部内容读取权限"))
}
func listAccessDenied(ctx context.Context) knowledgeapi.ListCulturalEntitiesResponseObject {
	if !isAuthenticated(ctx) {
		return knowledgeapi.ListCulturalEntities401ApplicationProblemPlusJSONResponse(problem(ctx, 401, "auth.required", "需要登录", "内部预览需要登录"))
	}
	return knowledgeapi.ListCulturalEntities403ApplicationProblemPlusJSONResponse(problem(ctx, 403, "content.internal_forbidden", "无权预览", "当前账号没有内部内容读取权限"))
}
func entityAccessDenied(ctx context.Context) knowledgeapi.GetCulturalEntityResponseObject {
	if !isAuthenticated(ctx) {
		return knowledgeapi.GetCulturalEntity401ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse: knowledgeapi.ProblemApplicationProblemPlusJSONResponse(problem(ctx, 401, "auth.required", "需要登录", "内部预览需要登录"))}
	}
	return knowledgeapi.GetCulturalEntity403ApplicationProblemPlusJSONResponse(problem(ctx, 403, "content.internal_forbidden", "无权预览", "当前账号没有内部内容读取权限"))
}
func relationsAccessDenied(ctx context.Context) knowledgeapi.ListCulturalEntityRelationsResponseObject {
	if !isAuthenticated(ctx) {
		return knowledgeapi.ListCulturalEntityRelations401ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse: knowledgeapi.ProblemApplicationProblemPlusJSONResponse(problem(ctx, 401, "auth.required", "需要登录", "内部预览需要登录"))}
	}
	return knowledgeapi.ListCulturalEntityRelations403ApplicationProblemPlusJSONResponse(problem(ctx, 403, "content.internal_forbidden", "无权预览", "当前账号没有内部内容读取权限"))
}
func listBadRequest(ctx context.Context) knowledgeapi.ListCulturalEntities400ApplicationProblemPlusJSONResponse {
	return knowledgeapi.ListCulturalEntities400ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse: knowledgeapi.ProblemApplicationProblemPlusJSONResponse(problem(ctx, 400, "request.invalid", "查询参数有误", "请检查搜索词和分页参数"))}
}
