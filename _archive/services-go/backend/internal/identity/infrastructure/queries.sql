-- name: CreateUserAccount :execresult
INSERT INTO user_account (public_id) VALUES (?);

-- name: CreateEmailIdentity :exec
INSERT INTO external_identity (user_id, provider, subject, email_normalized)
VALUES (?, 'email', ?, ?);

-- name: CreatePasswordCredential :exec
INSERT INTO credential (user_id, credential_type, secret_hash, algorithm)
VALUES (?, 'password', ?, 'argon2id-v1');

-- name: CreateUserProfile :exec
INSERT INTO user_profile (user_id, display_name, locale) VALUES (?, ?, 'zh-CN');

-- name: AssignRoleByCode :exec
INSERT INTO user_role (user_id, role_id)
SELECT ?, id FROM access_role WHERE code = ?;

-- name: RecordConsent :exec
INSERT INTO user_consent (user_id, consent_type, document_version, granted)
VALUES (?, ?, ?, ?);

-- name: GetIdentityByEmail :one
SELECT ua.id, ua.public_id, ua.account_status, ua.created_at,
       ei.email_normalized, ei.verified_at, c.secret_hash,
       COALESCE(up.display_name, '') AS display_name, COALESCE(up.locale, 'zh-CN') AS locale
FROM external_identity ei
JOIN user_account ua ON ua.id = ei.user_id
JOIN credential c ON c.user_id = ua.id AND c.credential_type = 'password' AND c.revoked_at IS NULL
LEFT JOIN user_profile up ON up.user_id = ua.id
WHERE ei.provider = 'email' AND ei.subject = ? AND ua.account_status = 'active'
ORDER BY c.created_at DESC
LIMIT 1;

-- name: GetUserByID :one
SELECT ua.id, ua.public_id, ua.account_status, ua.created_at,
       ei.email_normalized, ei.verified_at,
       COALESCE(up.display_name, '') AS display_name, COALESCE(up.locale, 'zh-CN') AS locale
FROM user_account ua
JOIN external_identity ei ON ei.user_id = ua.id AND ei.provider = 'email'
LEFT JOIN user_profile up ON up.user_id = ua.id
WHERE ua.id = ? AND ua.account_status = 'active'
LIMIT 1;

-- name: GetUserIDByPublicID :one
SELECT id FROM user_account WHERE public_id = ? AND account_status = 'active';

-- name: ListRoleCodes :many
SELECT ar.code
FROM user_role ur
JOIN access_role ar ON ar.id = ur.role_id
WHERE ur.user_id = ? AND (ur.expires_at IS NULL OR ur.expires_at > CURRENT_TIMESTAMP)
ORDER BY ar.code;

-- name: ListPermissionCodes :many
SELECT DISTINCT ap.code
FROM user_role ur
JOIN role_permission rp ON rp.role_id = ur.role_id
JOIN access_permission ap ON ap.id = rp.permission_id
WHERE ur.user_id = ? AND (ur.expires_at IS NULL OR ur.expires_at > CURRENT_TIMESTAMP)
ORDER BY ap.code;

-- name: UpdateUserProfile :exec
UPDATE user_profile SET display_name = ?, locale = ? WHERE user_id = ?;

-- name: GetUserPreferences :one
SELECT COALESCE(preferences_json, CAST('null' AS JSON)) AS preferences_json
FROM user_profile
WHERE user_id = ?
LIMIT 1;

-- name: GetUserPreferencesForUpdate :one
SELECT COALESCE(preferences_json, CAST('null' AS JSON)) AS preferences_json
FROM user_profile
WHERE user_id = ?
LIMIT 1 FOR UPDATE;

-- name: UpdateUserPreferences :exec
UPDATE user_profile SET preferences_json = ? WHERE user_id = ?;

-- name: CreateSession :execresult
INSERT INTO user_session (public_id, user_id, refresh_token_hash, device_label, expires_at)
VALUES (?, ?, ?, ?, ?);

-- name: GetSessionByPublicIDForUpdate :one
SELECT id, public_id, user_id, refresh_token_hash, device_label, expires_at, revoked_at, created_at
FROM user_session WHERE public_id = ? LIMIT 1 FOR UPDATE;

-- name: GetActiveSessionUser :one
SELECT user_id FROM user_session
WHERE public_id = ? AND revoked_at IS NULL AND expires_at > CURRENT_TIMESTAMP
LIMIT 1;

-- name: RotateSession :exec
UPDATE user_session
SET refresh_token_hash = ?, expires_at = ?
WHERE id = ? AND revoked_at IS NULL;

-- name: RevokeSessionByID :exec
UPDATE user_session SET revoked_at = COALESCE(revoked_at, CURRENT_TIMESTAMP) WHERE id = ?;

-- name: RevokeOwnedSession :execresult
UPDATE user_session
SET revoked_at = COALESCE(revoked_at, CURRENT_TIMESTAMP)
WHERE public_id = ? AND user_id = ?;

-- name: ListUserSessions :many
SELECT public_id, device_label, expires_at, revoked_at, created_at
FROM user_session
WHERE user_id = ?
ORDER BY created_at DESC
LIMIT 50;

-- name: DeleteOwnedInactiveSession :execresult
DELETE FROM user_session
WHERE public_id = ?
  AND user_id = ?
  AND (revoked_at IS NOT NULL OR expires_at <= CURRENT_TIMESTAMP);

-- name: CreateEmailVerificationChallenge :exec
INSERT INTO email_verification_challenge (public_id, user_id, token_hash, expires_at)
VALUES (?, ?, ?, ?);

-- name: ExpireOpenEmailChallenges :exec
UPDATE email_verification_challenge
SET consumed_at = COALESCE(consumed_at, CURRENT_TIMESTAMP)
WHERE user_id = ? AND consumed_at IS NULL;

-- name: GetEmailChallengeForUpdate :one
SELECT id, user_id, token_hash, expires_at, consumed_at, attempt_count
FROM email_verification_challenge
WHERE public_id = ?
LIMIT 1 FOR UPDATE;

-- name: IncrementEmailChallengeAttempt :exec
UPDATE email_verification_challenge SET attempt_count = attempt_count + 1 WHERE id = ?;

-- name: ConsumeEmailChallenge :exec
UPDATE email_verification_challenge SET consumed_at = CURRENT_TIMESTAMP WHERE id = ? AND consumed_at IS NULL;

-- name: MarkEmailIdentityVerified :exec
UPDATE external_identity SET verified_at = COALESCE(verified_at, CURRENT_TIMESTAMP)
WHERE user_id = ? AND provider = 'email';
