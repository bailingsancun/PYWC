package identityhttp

import (
	"context"
	"errors"
	"net"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	openapi_types "github.com/oapi-codegen/runtime/types"

	"github.com/cloud-shadow/platform/services/backend/internal/config"
	identityapi "github.com/cloud-shadow/platform/services/backend/internal/gen/identityapi"
	"github.com/cloud-shadow/platform/services/backend/internal/identity/application"
	"github.com/cloud-shadow/platform/services/backend/internal/identity/domain"
	"github.com/cloud-shadow/platform/services/backend/internal/platform"
	"github.com/cloud-shadow/platform/services/backend/internal/platform/httpx"
)

const refreshCookieName = "cloud_shadow_refresh"

type Handler struct {
	service *application.Service
	config  config.Config
}

func NewHandler(service *application.Service, cfg config.Config) *Handler {
	return &Handler{service: service, config: cfg}
}

func RegisterRoutes(router platform.Router, handler *Handler) {
	strict := identityapi.NewStrictHandlerWithOptions(handler, nil, identityapi.StrictGinServerOptions{
		RequestErrorHandlerFunc: func(c *gin.Context, _ error) {
			httpx.WriteProblem(c, http.StatusBadRequest, "request.invalid", "请求格式有误", "请检查提交字段")
		},
		HandlerErrorFunc: httpx.WriteInternalError,
	})
	identityapi.RegisterHandlersWithOptions(router, strict, identityapi.GinServerOptions{BaseURL: "/api/v2"})
}

func (h *Handler) CreateUser(ctx context.Context, request identityapi.CreateUserRequestObject) (identityapi.CreateUserResponseObject, error) {
	if request.Body == nil {
		return createUserBadRequest(ctx, "请填写注册信息"), nil
	}
	httpRequest := httpx.Request(ctx)
	if !h.service.AllowAttempt("register", clientIP(httpRequest), string(request.Body.Email)) {
		return identityapi.CreateUser429ApplicationProblemPlusJSONResponse(problem(ctx, 429, "auth.rate_limited", "请求过于频繁", "请稍后重试")), nil
	}
	user, err := h.service.Register(ctx, application.RegisterInput{
		Email: string(request.Body.Email), Password: request.Body.Password, DisplayName: request.Body.DisplayName,
		AcceptTerms: bool(request.Body.TermsAccepted), AcceptPrivacy: bool(request.Body.PrivacyAccepted),
	})
	if errors.Is(err, application.ErrInvalidInput) {
		return createUserBadRequest(ctx, "邮箱、密码、昵称或协议确认不符合要求"), nil
	}
	if errors.Is(err, application.ErrEmailAlreadyUsed) {
		return identityapi.CreateUser409ApplicationProblemPlusJSONResponse(problem(ctx, 409, "auth.registration_unavailable", "无法完成注册", "请检查注册信息或改用登录")), nil
	}
	if err != nil {
		return nil, err
	}
	return identityapi.CreateUser201JSONResponse(toAPIUser(user)), nil
}

func (h *Handler) CreateSession(ctx context.Context, request identityapi.CreateSessionRequestObject) (identityapi.CreateSessionResponseObject, error) {
	if request.Body == nil {
		return createSessionUnauthorized(ctx), nil
	}
	httpRequest := httpx.Request(ctx)
	if !h.service.AllowAttempt("login", clientIP(httpRequest), string(request.Body.Email)) {
		return identityapi.CreateSession429ApplicationProblemPlusJSONResponse(problem(ctx, 429, "auth.rate_limited", "请求过于频繁", "请稍后重试")), nil
	}
	device := ""
	if request.Body.DeviceLabel != nil {
		device = *request.Body.DeviceLabel
	} else if httpRequest != nil {
		device = deviceFromUserAgent(httpRequest.UserAgent())
	}
	remember := request.Body.Remember != nil && *request.Body.Remember
	authentication, err := h.service.Login(ctx, application.LoginInput{Email: string(request.Body.Email), Password: request.Body.Password, Remember: remember, DeviceLabel: device})
	if errors.Is(err, application.ErrInvalidCredentials) {
		return createSessionUnauthorized(ctx), nil
	}
	if err != nil {
		return nil, err
	}
	cookie := h.refreshCookie(authentication.RefreshToken, authentication.Session.ExpiresAt)
	return identityapi.CreateSession201JSONResponse{
		Body:    toAPIAuthentication(authentication),
		Headers: identityapi.CreateSession201ResponseHeaders{SetCookie: &cookie},
	}, nil
}

func (h *Handler) RenewSession(ctx context.Context, _ identityapi.RenewSessionRequestObject) (identityapi.RenewSessionResponseObject, error) {
	request := httpx.Request(ctx)
	if request == nil {
		return h.renewUnauthorized(ctx), nil
	}
	cookie, err := request.Cookie(refreshCookieName)
	if err != nil {
		return h.renewUnauthorized(ctx), nil
	}
	authentication, err := h.service.Renew(ctx, cookie.Value)
	if errors.Is(err, application.ErrUnauthenticated) {
		return h.renewUnauthorized(ctx), nil
	}
	if err != nil {
		return nil, err
	}
	rotatedCookie := h.refreshCookie(authentication.RefreshToken, authentication.Session.ExpiresAt)
	return identityapi.RenewSession200JSONResponse{
		Body:    toAPIAuthentication(authentication),
		Headers: identityapi.RenewSession200ResponseHeaders{SetCookie: &rotatedCookie},
	}, nil
}

func (h *Handler) GetCurrentUser(ctx context.Context, _ identityapi.GetCurrentUserRequestObject) (identityapi.GetCurrentUserResponseObject, error) {
	principal, ok := application.PrincipalFromContext(ctx)
	if !ok {
		return identityapi.GetCurrentUser401ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse: identityapi.ProblemApplicationProblemPlusJSONResponse(problem(ctx, 401, "auth.required", "需要登录", "请先登录后继续"))}, nil
	}
	user, err := h.service.UserByID(ctx, principal.UserID)
	if err != nil {
		return nil, err
	}
	return identityapi.GetCurrentUser200JSONResponse(toAPIUser(user)), nil
}

func (h *Handler) UpdateCurrentUser(ctx context.Context, request identityapi.UpdateCurrentUserRequestObject) (identityapi.UpdateCurrentUserResponseObject, error) {
	principal, ok := application.PrincipalFromContext(ctx)
	if !ok {
		return identityapi.UpdateCurrentUser401ApplicationProblemPlusJSONResponse(problem(ctx, 401, "auth.required", "需要登录", "请先登录后继续")), nil
	}
	if request.Body == nil {
		return updateUserBadRequest(ctx), nil
	}
	locale := "zh-CN"
	if request.Body.Locale != nil {
		locale = string(*request.Body.Locale)
	}
	user, err := h.service.UpdateProfile(ctx, principal.UserID, request.Body.DisplayName, locale)
	if errors.Is(err, application.ErrInvalidInput) {
		return updateUserBadRequest(ctx), nil
	}
	if err != nil {
		return nil, err
	}
	return identityapi.UpdateCurrentUser200JSONResponse(toAPIUser(user)), nil
}

func (h *Handler) ListCurrentUserSessions(ctx context.Context, _ identityapi.ListCurrentUserSessionsRequestObject) (identityapi.ListCurrentUserSessionsResponseObject, error) {
	principal, ok := application.PrincipalFromContext(ctx)
	if !ok {
		return identityapi.ListCurrentUserSessions401ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse: identityapi.ProblemApplicationProblemPlusJSONResponse(problem(ctx, 401, "auth.required", "需要登录", "请先登录后继续"))}, nil
	}
	sessions, err := h.service.Sessions(ctx, principal)
	if err != nil {
		return nil, err
	}
	items := make([]identityapi.SessionSummary, 0, len(sessions))
	for _, session := range sessions {
		items = append(items, toAPISession(session))
	}
	return identityapi.ListCurrentUserSessions200JSONResponse{Items: items}, nil
}

func (h *Handler) DeleteSessionRecord(ctx context.Context, request identityapi.DeleteSessionRecordRequestObject) (identityapi.DeleteSessionRecordResponseObject, error) {
	principal, ok := application.PrincipalFromContext(ctx)
	if !ok {
		return identityapi.DeleteSessionRecord401ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse: identityapi.ProblemApplicationProblemPlusJSONResponse(problem(ctx, 401, "auth.required", "需要登录", "请先登录后继续"))}, nil
	}
	if err := h.service.DeleteSessionRecord(ctx, principal, request.SessionId); errors.Is(err, application.ErrNotFound) {
		return identityapi.DeleteSessionRecord404ApplicationProblemPlusJSONResponse(problem(ctx, 404, "session.record_not_found", "无法删除会话记录", "该记录不存在、仍然有效或不属于当前用户")), nil
	} else if err != nil {
		return nil, err
	}
	return identityapi.DeleteSessionRecord204Response{}, nil
}

func (h *Handler) GetCurrentUserPreferences(ctx context.Context, _ identityapi.GetCurrentUserPreferencesRequestObject) (identityapi.GetCurrentUserPreferencesResponseObject, error) {
	principal, ok := application.PrincipalFromContext(ctx)
	if !ok {
		return identityapi.GetCurrentUserPreferences401ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse: identityapi.ProblemApplicationProblemPlusJSONResponse(problem(ctx, 401, "auth.required", "需要登录", "请先登录后继续"))}, nil
	}
	preferences, err := h.service.Preferences(ctx, principal.UserID)
	if err != nil {
		return nil, err
	}
	return identityapi.GetCurrentUserPreferences200JSONResponse(toAPIUserPreferences(preferences)), nil
}

func (h *Handler) UpdateCurrentUserPreferences(ctx context.Context, request identityapi.UpdateCurrentUserPreferencesRequestObject) (identityapi.UpdateCurrentUserPreferencesResponseObject, error) {
	principal, ok := application.PrincipalFromContext(ctx)
	if !ok {
		return identityapi.UpdateCurrentUserPreferences401ApplicationProblemPlusJSONResponse(problem(ctx, 401, "auth.required", "需要登录", "请先登录后继续")), nil
	}
	if request.Body == nil {
		return preferencesBadRequest(ctx), nil
	}
	preferences, err := h.service.UpdatePreferences(ctx, principal.UserID, application.AppearancePreferences{
		ThemeMode:             string(request.Body.Appearance.ThemeMode),
		MagneticCursorEnabled: request.Body.Appearance.MagneticCursorEnabled,
	}, request.Body.ExpectedRevision)
	if errors.Is(err, application.ErrInvalidInput) {
		return preferencesBadRequest(ctx), nil
	}
	if errors.Is(err, application.ErrPreferenceConflict) {
		return identityapi.UpdateCurrentUserPreferences409ApplicationProblemPlusJSONResponse(problem(ctx, 409, "preferences.conflict", "设置已在其他设备更新", "请重新读取最新设置后重试")), nil
	}
	if err != nil {
		return nil, err
	}
	return identityapi.UpdateCurrentUserPreferences200JSONResponse(toAPIUserPreferences(preferences)), nil
}

func (h *Handler) RevokeSession(ctx context.Context, request identityapi.RevokeSessionRequestObject) (identityapi.RevokeSessionResponseObject, error) {
	principal, ok := application.PrincipalFromContext(ctx)
	if !ok {
		return identityapi.RevokeSession401ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse: identityapi.ProblemApplicationProblemPlusJSONResponse(problem(ctx, 401, "auth.required", "需要登录", "请先登录后继续"))}, nil
	}
	err := h.service.RevokeSession(ctx, principal, request.SessionId)
	if errors.Is(err, application.ErrNotFound) {
		return identityapi.RevokeSession404ApplicationProblemPlusJSONResponse(problem(ctx, 404, "session.not_found", "未找到会话", "该会话不存在或不属于当前用户")), nil
	}
	if err != nil {
		return nil, err
	}
	return identityapi.RevokeSession204Response{}, nil
}

func (h *Handler) RequestEmailVerification(ctx context.Context, _ identityapi.RequestEmailVerificationRequestObject) (identityapi.RequestEmailVerificationResponseObject, error) {
	principal, ok := application.PrincipalFromContext(ctx)
	if !ok {
		return identityapi.RequestEmailVerification401ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse: identityapi.ProblemApplicationProblemPlusJSONResponse(problem(ctx, 401, "auth.required", "需要登录", "请先登录后继续"))}, nil
	}
	request := httpx.Request(ctx)
	if !h.service.AllowAttempt("verify-email", clientIP(request), principal.UserPublicID.String()) {
		return identityapi.RequestEmailVerification429ApplicationProblemPlusJSONResponse(problem(ctx, 429, "auth.rate_limited", "请求过于频繁", "请稍后重试")), nil
	}
	if err := h.service.RequestVerification(ctx, principal.UserID); err != nil {
		return nil, err
	}
	return identityapi.RequestEmailVerification202Response{}, nil
}

func (h *Handler) VerifyEmail(ctx context.Context, request identityapi.VerifyEmailRequestObject) (identityapi.VerifyEmailResponseObject, error) {
	if request.Body == nil {
		return verifyEmailBadRequest(ctx), nil
	}
	err := h.service.VerifyEmail(ctx, request.Body.ChallengeId, request.Body.Token)
	if errors.Is(err, application.ErrInvalidChallenge) {
		return verifyEmailBadRequest(ctx), nil
	}
	if err != nil {
		return nil, err
	}
	return identityapi.VerifyEmail204Response{}, nil
}

func (h *Handler) refreshCookie(value string, expiresAt time.Time) string {
	return (&http.Cookie{Name: refreshCookieName, Value: value, Path: "/api/v2/session-renewals", HttpOnly: true, Secure: h.config.SecureCookie, SameSite: http.SameSiteLaxMode, Expires: expiresAt, MaxAge: max(0, int(time.Until(expiresAt).Seconds()))}).String()
}

func (h *Handler) clearRefreshCookie() string {
	return (&http.Cookie{
		Name: refreshCookieName, Value: "", Path: "/api/v2/session-renewals",
		HttpOnly: true, Secure: h.config.SecureCookie, SameSite: http.SameSiteLaxMode,
		Expires: time.Unix(1, 0).UTC(), MaxAge: -1,
	}).String()
}

func toAPIAuthentication(value application.Authentication) identityapi.Authentication {
	return identityapi.Authentication{AccessToken: value.AccessToken, ExpiresIn: int(domain.AccessTokenLifetime.Seconds()), Session: toAPISession(value.Session), User: toAPIUser(value.User)}
}

func toAPIUser(user application.User) identityapi.User {
	return identityapi.User{Id: user.PublicID, Email: openapi_types.Email(user.Email), EmailVerified: user.EmailVerified, DisplayName: user.DisplayName, Locale: user.Locale, Roles: user.Roles, Permissions: user.Permissions, CreatedAt: user.CreatedAt}
}

func toAPISession(session application.Session) identityapi.SessionSummary {
	return identityapi.SessionSummary{Id: session.PublicID, DeviceLabel: session.Device, CreatedAt: session.CreatedAt, ExpiresAt: session.ExpiresAt, Current: session.Current, Revoked: session.Revoked}
}

func toAPIUserPreferences(value application.UserPreferences) identityapi.UserPreferences {
	return identityapi.UserPreferences{
		Version:  1,
		Revision: value.Revision,
		Appearance: identityapi.AppearancePreferences{
			ThemeMode:             identityapi.AppearancePreferencesThemeMode(value.Appearance.ThemeMode),
			MagneticCursorEnabled: value.Appearance.MagneticCursorEnabled,
		},
		UpdatedAt: value.UpdatedAt,
	}
}

func problem(ctx context.Context, status int, code, title, detail string) identityapi.Problem {
	value := httpx.NewProblem(ctx, status, code, title, detail)
	return identityapi.Problem{Type: value.Type, Title: value.Title, Status: value.Status, Detail: &value.Detail, Code: value.Code, TraceId: value.TraceID}
}

func createUserBadRequest(ctx context.Context, detail string) identityapi.CreateUser400ApplicationProblemPlusJSONResponse {
	return identityapi.CreateUser400ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse: identityapi.ProblemApplicationProblemPlusJSONResponse(problem(ctx, 400, "request.invalid", "注册信息有误", detail))}
}

func createSessionUnauthorized(ctx context.Context) identityapi.CreateSession401ApplicationProblemPlusJSONResponse {
	return identityapi.CreateSession401ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse: identityapi.ProblemApplicationProblemPlusJSONResponse(problem(ctx, 401, "auth.invalid_credentials", "无法登录", "邮箱或密码不正确"))}
}

func (h *Handler) renewUnauthorized(ctx context.Context) identityapi.RenewSession401ApplicationProblemPlusJSONResponse {
	clearedCookie := h.clearRefreshCookie()
	return identityapi.RenewSession401ApplicationProblemPlusJSONResponse{
		Body:    problem(ctx, 401, "auth.session_expired", "会话已失效", "请重新登录"),
		Headers: identityapi.RenewSession401ResponseHeaders{SetCookie: &clearedCookie},
	}
}

func updateUserBadRequest(ctx context.Context) identityapi.UpdateCurrentUser400ApplicationProblemPlusJSONResponse {
	return identityapi.UpdateCurrentUser400ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse: identityapi.ProblemApplicationProblemPlusJSONResponse(problem(ctx, 400, "request.invalid", "资料格式有误", "昵称长度应为 2 至 128 个字符"))}
}

func verifyEmailBadRequest(ctx context.Context) identityapi.VerifyEmail400ApplicationProblemPlusJSONResponse {
	return identityapi.VerifyEmail400ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse: identityapi.ProblemApplicationProblemPlusJSONResponse(problem(ctx, 400, "auth.invalid_challenge", "验证链接无效", "验证信息已过期、已使用或不正确"))}
}

func preferencesBadRequest(ctx context.Context) identityapi.UpdateCurrentUserPreferences400ApplicationProblemPlusJSONResponse {
	return identityapi.UpdateCurrentUserPreferences400ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse: identityapi.ProblemApplicationProblemPlusJSONResponse(problem(ctx, 400, "request.invalid", "外观设置格式有误", "请检查主题模式与磁吸光标设置"))}
}

func clientIP(request *http.Request) string {
	if request == nil {
		return "unknown"
	}
	host, _, err := net.SplitHostPort(request.RemoteAddr)
	if err != nil {
		host = request.RemoteAddr
	}
	remoteIP := net.ParseIP(host)
	if remoteIP != nil && remoteIP.IsLoopback() {
		if forwardedIP := net.ParseIP(strings.TrimSpace(request.Header.Get("X-Real-IP"))); forwardedIP != nil {
			return forwardedIP.String()
		}
	}
	return host
}

func deviceFromUserAgent(userAgent string) string {
	switch {
	case strings.Contains(userAgent, "Edg/"):
		return "Edge 浏览器"
	case strings.Contains(userAgent, "Chrome/"):
		return "Chrome 浏览器"
	case strings.Contains(userAgent, "Firefox/"):
		return "Firefox 浏览器"
	case strings.Contains(userAgent, "Safari/"):
		return "Safari 浏览器"
	default:
		return "Web 浏览器"
	}
}
