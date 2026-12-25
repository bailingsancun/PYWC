package application

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/mail"
	"strings"
	"time"

	"github.com/go-sql-driver/mysql"
	"github.com/google/uuid"

	"github.com/cloud-shadow/platform/services/backend/internal/identity/domain"
	identitydb "github.com/cloud-shadow/platform/services/backend/internal/identity/infrastructure/identitydb"
)

const consentVersion = "internal-2026-07-31"

type User struct {
	InternalID    uint64
	PublicID      uuid.UUID
	Email         string
	EmailVerified bool
	DisplayName   string
	Locale        string
	Roles         []string
	Permissions   []string
	CreatedAt     time.Time
}

type Session struct {
	PublicID  uuid.UUID
	Device    string
	CreatedAt time.Time
	ExpiresAt time.Time
	Revoked   bool
	Current   bool
}

type Authentication struct {
	AccessToken  string
	User         User
	Session      Session
	RefreshToken string
}

type AppearancePreferences struct {
	ThemeMode             string `json:"themeMode"`
	MagneticCursorEnabled bool   `json:"magneticCursorEnabled"`
}

type UserPreferences struct {
	Version    int                   `json:"version"`
	Revision   int                   `json:"revision"`
	Appearance AppearancePreferences `json:"appearance"`
	UpdatedAt  time.Time             `json:"updatedAt"`
}

type RegisterInput struct {
	Email         string
	Password      string
	DisplayName   string
	AcceptTerms   bool
	AcceptPrivacy bool
}

type LoginInput struct {
	Email       string
	Password    string
	Remember    bool
	DeviceLabel string
	RateKey     string
}

type Service struct {
	database  *sql.DB
	queries   *identitydb.Queries
	tokens    *domain.TokenManager
	mailer    Mailer
	dummyHash string
	limiter   *RateLimiter
}

func NewService(database *sql.DB, tokens *domain.TokenManager, mailer Mailer) (*Service, error) {
	dummyHash, err := domain.HashPassword("cloud-shadow-dummy-password")
	if err != nil {
		return nil, err
	}
	return &Service{
		database:  database,
		queries:   identitydb.New(database),
		tokens:    tokens,
		mailer:    mailer,
		dummyHash: dummyHash,
		limiter:   NewRateLimiter(10*time.Minute, 10),
	}, nil
}

func NormalizeEmail(value string) string {
	return strings.ToLower(strings.TrimSpace(value))
}

func ValidateEmail(value string) bool {
	address, err := mail.ParseAddress(value)
	return err == nil && address.Address == value && strings.Contains(value, "@")
}

func (s *Service) AllowAttempt(kind, ip, email string) bool {
	return s.limiter.Allow(kind+"|"+ip+"|"+NormalizeEmail(email), time.Now())
}

func (s *Service) Register(ctx context.Context, input RegisterInput) (User, error) {
	email := NormalizeEmail(input.Email)
	displayName := strings.TrimSpace(input.DisplayName)
	if !ValidateEmail(email) || len(input.Password) < 10 || len(input.Password) > 128 || len([]rune(displayName)) < 2 || len([]rune(displayName)) > 128 || !input.AcceptTerms || !input.AcceptPrivacy {
		return User{}, ErrInvalidInput
	}
	passwordHash, err := domain.HashPassword(input.Password)
	if err != nil {
		return User{}, ErrInvalidInput
	}
	publicID, err := uuid.NewV7()
	if err != nil {
		return User{}, err
	}
	tx, err := s.database.BeginTx(ctx, nil)
	if err != nil {
		return User{}, err
	}
	defer tx.Rollback()
	queries := s.queries.WithTx(tx)
	result, err := queries.CreateUserAccount(ctx, publicID[:])
	if err != nil {
		return User{}, translateDatabaseError(err)
	}
	insertedID, err := result.LastInsertId()
	if err != nil {
		return User{}, err
	}
	userID := uint64(insertedID)
	if err := queries.CreateEmailIdentity(ctx, identitydb.CreateEmailIdentityParams{UserID: userID, Subject: email, EmailNormalized: sql.NullString{String: email, Valid: true}}); err != nil {
		return User{}, translateDatabaseError(err)
	}
	if err := queries.CreatePasswordCredential(ctx, identitydb.CreatePasswordCredentialParams{UserID: userID, SecretHash: passwordHash}); err != nil {
		return User{}, err
	}
	if err := queries.CreateUserProfile(ctx, identitydb.CreateUserProfileParams{UserID: userID, DisplayName: sql.NullString{String: displayName, Valid: true}}); err != nil {
		return User{}, err
	}
	if err := queries.AssignRoleByCode(ctx, identitydb.AssignRoleByCodeParams{UserID: userID, Code: "user"}); err != nil {
		return User{}, err
	}
	for _, consentType := range []string{"terms", "privacy"} {
		if err := queries.RecordConsent(ctx, identitydb.RecordConsentParams{UserID: userID, ConsentType: consentType, DocumentVersion: consentVersion, Granted: true}); err != nil {
			return User{}, err
		}
	}
	if err := tx.Commit(); err != nil {
		return User{}, translateDatabaseError(err)
	}
	user, err := s.UserByID(ctx, userID)
	if err != nil {
		return User{}, err
	}
	if err := s.RequestVerification(ctx, userID); err != nil {
		slog.Error("verification message could not be queued", "userId", publicID.String(), "error", err)
	}
	return user, nil
}

func (s *Service) Login(ctx context.Context, input LoginInput) (Authentication, error) {
	email := NormalizeEmail(input.Email)
	if !ValidateEmail(email) || len(input.Password) > 128 {
		_ = domain.VerifyPassword(input.Password, s.dummyHash)
		return Authentication{}, ErrInvalidCredentials
	}
	row, err := s.queries.GetIdentityByEmail(ctx, email)
	if err != nil {
		_ = domain.VerifyPassword(input.Password, s.dummyHash)
		if errors.Is(err, sql.ErrNoRows) {
			return Authentication{}, ErrInvalidCredentials
		}
		return Authentication{}, err
	}
	if !domain.VerifyPassword(input.Password, row.SecretHash) {
		return Authentication{}, ErrInvalidCredentials
	}
	user, err := s.UserByID(ctx, row.ID)
	if err != nil {
		return Authentication{}, err
	}
	return s.createSession(ctx, user, input.Remember, input.DeviceLabel)
}

func (s *Service) createSession(ctx context.Context, user User, remember bool, deviceLabel string) (Authentication, error) {
	sessionID, err := uuid.NewV7()
	if err != nil {
		return Authentication{}, err
	}
	secret, secretHash, err := newRefreshSecret()
	if err != nil {
		return Authentication{}, err
	}
	now := time.Now().UTC()
	lifetime := 24 * time.Hour
	if remember {
		lifetime = 30 * 24 * time.Hour
	}
	expiresAt := now.Add(lifetime)
	deviceLabel = strings.TrimSpace(deviceLabel)
	if deviceLabel == "" {
		deviceLabel = "Web 浏览器"
	}
	if len([]rune(deviceLabel)) > 255 {
		deviceLabel = string([]rune(deviceLabel)[:255])
	}
	_, err = s.queries.CreateSession(ctx, identitydb.CreateSessionParams{
		PublicID: sessionID[:], UserID: user.InternalID, RefreshTokenHash: secretHash[:],
		DeviceLabel: sql.NullString{String: deviceLabel, Valid: true}, ExpiresAt: expiresAt,
	})
	if err != nil {
		return Authentication{}, err
	}
	accessToken, err := s.tokens.Issue(user.PublicID, sessionID, now)
	if err != nil {
		return Authentication{}, err
	}
	return Authentication{
		AccessToken:  accessToken,
		RefreshToken: sessionID.String() + "." + secret,
		User:         user,
		Session:      Session{PublicID: sessionID, Device: deviceLabel, CreatedAt: now, ExpiresAt: expiresAt, Current: true},
	}, nil
}

func (s *Service) Renew(ctx context.Context, cookieValue string) (Authentication, error) {
	parts := strings.SplitN(cookieValue, ".", 2)
	if len(parts) != 2 {
		return Authentication{}, ErrUnauthenticated
	}
	sessionID, err := uuid.Parse(parts[0])
	if err != nil {
		return Authentication{}, ErrUnauthenticated
	}
	providedSecret, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil || len(providedSecret) != 32 {
		return Authentication{}, ErrUnauthenticated
	}
	providedHash := sha256.Sum256(providedSecret)
	tx, err := s.database.BeginTx(ctx, nil)
	if err != nil {
		return Authentication{}, err
	}
	defer tx.Rollback()
	queries := s.queries.WithTx(tx)
	row, err := queries.GetSessionByPublicIDForUpdate(ctx, sessionID[:])
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return Authentication{}, ErrUnauthenticated
		}
		return Authentication{}, err
	}
	if row.RevokedAt.Valid || !row.ExpiresAt.After(time.Now().UTC()) {
		return Authentication{}, ErrUnauthenticated
	}
	if subtle.ConstantTimeCompare(providedHash[:], row.RefreshTokenHash) != 1 {
		if err := queries.RevokeSessionByID(ctx, row.ID); err != nil {
			return Authentication{}, err
		}
		if err := tx.Commit(); err != nil {
			return Authentication{}, err
		}
		return Authentication{}, ErrUnauthenticated
	}
	newSecret, newHash, err := newRefreshSecret()
	if err != nil {
		return Authentication{}, err
	}
	if err := queries.RotateSession(ctx, identitydb.RotateSessionParams{RefreshTokenHash: newHash[:], ExpiresAt: row.ExpiresAt, ID: row.ID}); err != nil {
		return Authentication{}, err
	}
	if err := tx.Commit(); err != nil {
		return Authentication{}, err
	}
	user, err := s.UserByID(ctx, row.UserID)
	if err != nil {
		return Authentication{}, err
	}
	now := time.Now().UTC()
	accessToken, err := s.tokens.Issue(user.PublicID, sessionID, now)
	if err != nil {
		return Authentication{}, err
	}
	device := "Web 浏览器"
	if row.DeviceLabel.Valid {
		device = row.DeviceLabel.String
	}
	return Authentication{
		AccessToken: accessToken, RefreshToken: sessionID.String() + "." + newSecret, User: user,
		Session: Session{PublicID: sessionID, Device: device, CreatedAt: row.CreatedAt, ExpiresAt: row.ExpiresAt, Current: true},
	}, nil
}

func (s *Service) UserByID(ctx context.Context, userID uint64) (User, error) {
	row, err := s.queries.GetUserByID(ctx, userID)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return User{}, ErrNotFound
		}
		return User{}, err
	}
	roles, err := s.queries.ListRoleCodes(ctx, userID)
	if err != nil {
		return User{}, err
	}
	permissions, err := s.queries.ListPermissionCodes(ctx, userID)
	if err != nil {
		return User{}, err
	}
	publicID, err := uuid.FromBytes(row.PublicID)
	if err != nil {
		return User{}, err
	}
	return User{
		InternalID: userID, PublicID: publicID, Email: row.EmailNormalized.String,
		EmailVerified: row.VerifiedAt.Valid, DisplayName: row.DisplayName, Locale: row.Locale,
		Roles: roles, Permissions: permissions, CreatedAt: row.CreatedAt,
	}, nil
}

func (s *Service) UpdateProfile(ctx context.Context, userID uint64, displayName, locale string) (User, error) {
	displayName = strings.TrimSpace(displayName)
	if len([]rune(displayName)) < 2 || len([]rune(displayName)) > 128 || locale != "zh-CN" {
		return User{}, ErrInvalidInput
	}
	if err := s.queries.UpdateUserProfile(ctx, identitydb.UpdateUserProfileParams{DisplayName: sql.NullString{String: displayName, Valid: true}, Locale: locale, UserID: userID}); err != nil {
		return User{}, err
	}
	return s.UserByID(ctx, userID)
}

func (s *Service) Preferences(ctx context.Context, userID uint64) (UserPreferences, error) {
	value, err := s.queries.GetUserPreferences(ctx, userID)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return UserPreferences{}, ErrNotFound
		}
		return UserPreferences{}, err
	}
	return decodePreferences(value)
}

func (s *Service) UpdatePreferences(ctx context.Context, userID uint64, appearance AppearancePreferences, expectedRevision int) (UserPreferences, error) {
	if !validAppearance(appearance) || expectedRevision < 0 {
		return UserPreferences{}, ErrInvalidInput
	}
	tx, err := s.database.BeginTx(ctx, nil)
	if err != nil {
		return UserPreferences{}, err
	}
	defer tx.Rollback()
	queries := s.queries.WithTx(tx)
	stored, err := queries.GetUserPreferencesForUpdate(ctx, userID)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return UserPreferences{}, ErrNotFound
		}
		return UserPreferences{}, err
	}
	current, err := decodePreferences(stored)
	if err != nil {
		return UserPreferences{}, err
	}
	if current.Revision != expectedRevision {
		return UserPreferences{}, ErrPreferenceConflict
	}
	next := UserPreferences{
		Version:    1,
		Revision:   current.Revision + 1,
		Appearance: appearance,
		UpdatedAt:  time.Now().UTC(),
	}
	encoded, err := json.Marshal(next)
	if err != nil {
		return UserPreferences{}, err
	}
	if err := queries.UpdateUserPreferences(ctx, identitydb.UpdateUserPreferencesParams{PreferencesJson: encoded, UserID: userID}); err != nil {
		return UserPreferences{}, err
	}
	if err := tx.Commit(); err != nil {
		return UserPreferences{}, err
	}
	return next, nil
}

func decodePreferences(value json.RawMessage) (UserPreferences, error) {
	if len(value) == 0 || string(value) == "null" {
		return UserPreferences{
			Version:    1,
			Revision:   0,
			Appearance: AppearancePreferences{ThemeMode: "system", MagneticCursorEnabled: true},
			UpdatedAt:  time.Unix(0, 0).UTC(),
		}, nil
	}
	var preferences UserPreferences
	if err := json.Unmarshal(value, &preferences); err != nil {
		return UserPreferences{}, fmt.Errorf("decode user preferences: %w", err)
	}
	if preferences.Version != 1 || preferences.Revision < 0 || !validAppearance(preferences.Appearance) || preferences.UpdatedAt.IsZero() {
		return UserPreferences{}, errors.New("stored user preferences are invalid")
	}
	return preferences, nil
}

func validAppearance(value AppearancePreferences) bool {
	return value.ThemeMode == "light" || value.ThemeMode == "dark" || value.ThemeMode == "system"
}

func (s *Service) Sessions(ctx context.Context, principal Principal) ([]Session, error) {
	rows, err := s.queries.ListUserSessions(ctx, principal.UserID)
	if err != nil {
		return nil, err
	}
	items := make([]Session, 0, len(rows))
	for _, row := range rows {
		publicID, err := uuid.FromBytes(row.PublicID)
		if err != nil {
			return nil, err
		}
		device := "未知设备"
		if row.DeviceLabel.Valid {
			device = row.DeviceLabel.String
		}
		items = append(items, Session{PublicID: publicID, Device: device, CreatedAt: row.CreatedAt, ExpiresAt: row.ExpiresAt, Revoked: row.RevokedAt.Valid, Current: publicID == principal.SessionPublicID})
	}
	return items, nil
}

func (s *Service) RevokeSession(ctx context.Context, principal Principal, sessionID uuid.UUID) error {
	result, err := s.queries.RevokeOwnedSession(ctx, identitydb.RevokeOwnedSessionParams{PublicID: sessionID[:], UserID: principal.UserID})
	if err != nil {
		return err
	}
	affected, err := result.RowsAffected()
	if err != nil {
		return err
	}
	if affected == 0 {
		return ErrNotFound
	}
	return nil
}

func (s *Service) DeleteSessionRecord(ctx context.Context, principal Principal, sessionID uuid.UUID) error {
	result, err := s.queries.DeleteOwnedInactiveSession(ctx, identitydb.DeleteOwnedInactiveSessionParams{
		PublicID: sessionID[:],
		UserID:   principal.UserID,
	})
	if err != nil {
		return err
	}
	affected, err := result.RowsAffected()
	if err != nil {
		return err
	}
	if affected == 0 {
		return ErrNotFound
	}
	return nil
}

func (s *Service) RequestVerification(ctx context.Context, userID uint64) error {
	user, err := s.UserByID(ctx, userID)
	if err != nil {
		return err
	}
	if user.EmailVerified {
		return nil
	}
	challengeID, err := uuid.NewV7()
	if err != nil {
		return err
	}
	tokenBytes := make([]byte, 32)
	if _, err := rand.Read(tokenBytes); err != nil {
		return err
	}
	token := base64.RawURLEncoding.EncodeToString(tokenBytes)
	tokenHash := sha256.Sum256(tokenBytes)
	expiresAt := time.Now().UTC().Add(30 * time.Minute)
	tx, err := s.database.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	queries := s.queries.WithTx(tx)
	if err := queries.ExpireOpenEmailChallenges(ctx, userID); err != nil {
		return err
	}
	if err := queries.CreateEmailVerificationChallenge(ctx, identitydb.CreateEmailVerificationChallengeParams{PublicID: challengeID[:], UserID: userID, TokenHash: tokenHash[:], ExpiresAt: expiresAt}); err != nil {
		return err
	}
	if err := tx.Commit(); err != nil {
		return err
	}
	messageID, err := s.mailer.SendVerification(ctx, user.Email, challengeID, token, expiresAt)
	if err != nil {
		return err
	}
	slog.Info("verification message queued", "messageId", messageID)
	return nil
}

func (s *Service) VerifyEmail(ctx context.Context, challengeID uuid.UUID, token string) error {
	tokenBytes, err := base64.RawURLEncoding.DecodeString(token)
	if err != nil || len(tokenBytes) != 32 {
		return ErrInvalidChallenge
	}
	tokenHash := sha256.Sum256(tokenBytes)
	tx, err := s.database.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	queries := s.queries.WithTx(tx)
	challenge, err := queries.GetEmailChallengeForUpdate(ctx, challengeID[:])
	if err != nil {
		return ErrInvalidChallenge
	}
	if challenge.ConsumedAt.Valid || !challenge.ExpiresAt.After(time.Now().UTC()) || challenge.AttemptCount >= 5 || subtle.ConstantTimeCompare(tokenHash[:], challenge.TokenHash) != 1 {
		if challenge.AttemptCount < 5 {
			_ = queries.IncrementEmailChallengeAttempt(ctx, challenge.ID)
			_ = tx.Commit()
		}
		return ErrInvalidChallenge
	}
	if err := queries.ConsumeEmailChallenge(ctx, challenge.ID); err != nil {
		return err
	}
	if err := queries.MarkEmailIdentityVerified(ctx, challenge.UserID); err != nil {
		return err
	}
	return tx.Commit()
}

func (s *Service) Bootstrap(ctx context.Context, email, password, displayName string, roles []string) (User, error) {
	user, err := s.Register(ctx, RegisterInput{Email: email, Password: password, DisplayName: displayName, AcceptTerms: true, AcceptPrivacy: true})
	if err != nil {
		return User{}, err
	}
	tx, err := s.database.BeginTx(ctx, nil)
	if err != nil {
		return User{}, err
	}
	defer tx.Rollback()
	queries := s.queries.WithTx(tx)
	for _, role := range roles {
		if role != "editor" && role != "reviewer" {
			return User{}, fmt.Errorf("unsupported bootstrap role %q", role)
		}
		if err := queries.AssignRoleByCode(ctx, identitydb.AssignRoleByCodeParams{UserID: user.InternalID, Code: role}); err != nil {
			return User{}, err
		}
	}
	if err := tx.Commit(); err != nil {
		return User{}, err
	}
	return s.UserByID(ctx, user.InternalID)
}

func newRefreshSecret() (string, [32]byte, error) {
	value := make([]byte, 32)
	if _, err := rand.Read(value); err != nil {
		return "", [32]byte{}, err
	}
	return base64.RawURLEncoding.EncodeToString(value), sha256.Sum256(value), nil
}

func translateDatabaseError(err error) error {
	var mysqlError *mysql.MySQLError
	if errors.As(err, &mysqlError) && mysqlError.Number == 1062 {
		return ErrEmailAlreadyUsed
	}
	return err
}
