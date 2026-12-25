package domain

import (
	"errors"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"

	"github.com/cloud-shadow/platform/services/backend/internal/config"
)

const AccessTokenLifetime = 15 * time.Minute

type AccessClaims struct {
	SessionID string `json:"sid"`
	jwt.RegisteredClaims
}

type TokenManager struct {
	secret   []byte
	issuer   string
	audience string
}

func NewTokenManager(cfg config.Config) *TokenManager {
	return &TokenManager{secret: []byte(cfg.JWTSecret), issuer: cfg.JWTIssuer, audience: cfg.JWTAudience}
}

func (m *TokenManager) Issue(userID, sessionID uuid.UUID, now time.Time) (string, error) {
	claims := AccessClaims{
		SessionID: sessionID.String(),
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   userID.String(),
			Issuer:    m.issuer,
			Audience:  jwt.ClaimStrings{m.audience},
			IssuedAt:  jwt.NewNumericDate(now),
			ExpiresAt: jwt.NewNumericDate(now.Add(AccessTokenLifetime)),
		},
	}
	return jwt.NewWithClaims(jwt.SigningMethodHS256, claims).SignedString(m.secret)
}

func (m *TokenManager) Parse(raw string) (AccessClaims, error) {
	claims := AccessClaims{}
	token, err := jwt.ParseWithClaims(raw, &claims, func(token *jwt.Token) (any, error) {
		if token.Method != jwt.SigningMethodHS256 {
			return nil, errors.New("unexpected signing method")
		}
		return m.secret, nil
	}, jwt.WithIssuer(m.issuer), jwt.WithAudience(m.audience), jwt.WithExpirationRequired(), jwt.WithValidMethods([]string{"HS256"}))
	if err != nil || !token.Valid {
		return AccessClaims{}, errors.New("invalid access token")
	}
	if _, err := uuid.Parse(claims.Subject); err != nil {
		return AccessClaims{}, errors.New("invalid access token subject")
	}
	if _, err := uuid.Parse(claims.SessionID); err != nil {
		return AccessClaims{}, errors.New("invalid access token session")
	}
	return claims, nil
}
