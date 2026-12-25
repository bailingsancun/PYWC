package application

import (
	"context"
	"database/sql"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/cloud-shadow/platform/services/backend/internal/identity/domain"
	identitydb "github.com/cloud-shadow/platform/services/backend/internal/identity/infrastructure/identitydb"
	"github.com/cloud-shadow/platform/services/backend/internal/platform"
	"github.com/cloud-shadow/platform/services/backend/internal/platform/httpx"
)

type Principal struct {
	UserID          uint64
	UserPublicID    uuid.UUID
	SessionPublicID uuid.UUID
	Permissions     map[string]struct{}
}

func (p Principal) HasPermission(permission string) bool {
	_, ok := p.Permissions[permission]
	return ok
}

type principalContextKey struct{}

const principalGinKey = "cloud-shadow.principal"

func PrincipalFromContext(ctx context.Context) (Principal, bool) {
	if getter, ok := ctx.(interface{ Get(string) (any, bool) }); ok {
		if value, exists := getter.Get(principalGinKey); exists {
			principal, valid := value.(Principal)
			return principal, valid
		}
	}
	principal, ok := httpx.StandardContext(ctx).Value(principalContextKey{}).(Principal)
	return principal, ok
}

type Authorizer struct {
	tokens  *domain.TokenManager
	queries *identitydb.Queries
}

func NewAuthorizer(tokens *domain.TokenManager, database *sql.DB) *Authorizer {
	return &Authorizer{tokens: tokens, queries: identitydb.New(database)}
}

func RegisterAuthenticationMiddleware(router platform.Router, authorizer *Authorizer) {
	router.Use(func(c *gin.Context) {
		header := strings.TrimSpace(c.GetHeader("Authorization"))
		if header == "" {
			c.Next()
			return
		}
		parts := strings.SplitN(header, " ", 2)
		if len(parts) != 2 || !strings.EqualFold(parts[0], "Bearer") {
			c.Next()
			return
		}
		claims, err := authorizer.tokens.Parse(parts[1])
		if err != nil {
			c.Next()
			return
		}
		userPublicID, err := uuid.Parse(claims.Subject)
		if err != nil {
			c.Next()
			return
		}
		sessionPublicID, err := uuid.Parse(claims.SessionID)
		if err != nil {
			c.Next()
			return
		}
		userID, err := authorizer.queries.GetUserIDByPublicID(c.Request.Context(), userPublicID[:])
		if err != nil {
			c.Next()
			return
		}
		sessionUserID, err := authorizer.queries.GetActiveSessionUser(c.Request.Context(), sessionPublicID[:])
		if err != nil || sessionUserID != userID {
			c.Next()
			return
		}
		permissions, err := authorizer.queries.ListPermissionCodes(c.Request.Context(), userID)
		if err != nil {
			c.Next()
			return
		}
		permissionSet := make(map[string]struct{}, len(permissions))
		for _, permission := range permissions {
			permissionSet[permission] = struct{}{}
		}
		principal := Principal{UserID: userID, UserPublicID: userPublicID, SessionPublicID: sessionPublicID, Permissions: permissionSet}
		c.Set(principalGinKey, principal)
		c.Request = c.Request.WithContext(context.WithValue(c.Request.Context(), principalContextKey{}, principal))
		c.Next()
	})
}
