USE `cloud_shadow_v2`;

SET NAMES utf8mb4;
SET time_zone = '+00:00';

START TRANSACTION;

-- UUIDv7 embeds the real creation instant. Only accounts whose MySQL-generated
-- created_at is approximately eight hours ahead are affected, so rerunning this
-- migration or applying it on an already-UTC server is a no-op.
CREATE TEMPORARY TABLE `_migration_018_affected_user` (
  `user_id` bigint unsigned NOT NULL,
  PRIMARY KEY (`user_id`)
) ENGINE=InnoDB;

INSERT INTO `_migration_018_affected_user` (`user_id`)
SELECT `id`
FROM `user_account`
WHERE TIMESTAMPDIFF(
  SECOND,
  FROM_UNIXTIME(CONV(SUBSTRING(HEX(`public_id`), 1, 12), 16, 10) / 1000),
  `created_at`
) BETWEEN 28790 AND 28810;

UPDATE `user_account` account
JOIN `_migration_018_affected_user` affected ON affected.user_id = account.id
SET account.created_at = DATE_SUB(account.created_at, INTERVAL 8 HOUR),
    account.updated_at = DATE_SUB(account.updated_at, INTERVAL 8 HOUR);

UPDATE `external_identity` identity_record
JOIN `_migration_018_affected_user` affected ON affected.user_id = identity_record.user_id
SET identity_record.created_at = DATE_SUB(identity_record.created_at, INTERVAL 8 HOUR),
    identity_record.verified_at = CASE
      WHEN identity_record.verified_at IS NULL THEN NULL
      ELSE DATE_SUB(identity_record.verified_at, INTERVAL 8 HOUR)
    END;

UPDATE `credential` credential_record
JOIN `_migration_018_affected_user` affected ON affected.user_id = credential_record.user_id
SET credential_record.created_at = DATE_SUB(credential_record.created_at, INTERVAL 8 HOUR),
    credential_record.revoked_at = CASE
      WHEN credential_record.revoked_at IS NULL THEN NULL
      ELSE DATE_SUB(credential_record.revoked_at, INTERVAL 8 HOUR)
    END;

UPDATE `user_session` session_record
JOIN `_migration_018_affected_user` affected ON affected.user_id = session_record.user_id
SET session_record.created_at = DATE_SUB(session_record.created_at, INTERVAL 8 HOUR),
    session_record.revoked_at = CASE
      WHEN session_record.revoked_at IS NULL THEN NULL
      ELSE DATE_SUB(session_record.revoked_at, INTERVAL 8 HOUR)
    END;

UPDATE `user_role` role_record
JOIN `_migration_018_affected_user` affected ON affected.user_id = role_record.user_id
SET role_record.granted_at = DATE_SUB(role_record.granted_at, INTERVAL 8 HOUR);

UPDATE `user_consent` consent_record
JOIN `_migration_018_affected_user` affected ON affected.user_id = consent_record.user_id
SET consent_record.recorded_at = DATE_SUB(consent_record.recorded_at, INTERVAL 8 HOUR);

UPDATE `email_verification_challenge` challenge
JOIN `_migration_018_affected_user` affected ON affected.user_id = challenge.user_id
SET challenge.created_at = DATE_SUB(challenge.created_at, INTERVAL 8 HOUR),
    challenge.consumed_at = CASE
      WHEN challenge.consumed_at IS NULL THEN NULL
      ELSE DATE_SUB(challenge.consumed_at, INTERVAL 8 HOUR)
    END;

INSERT INTO `schema_migration` (`version`, `description`)
SELECT '018', '统一身份与会话审计时间为 UTC，并校正已确认的本地时区偏移'
WHERE NOT EXISTS (SELECT 1 FROM `schema_migration` WHERE `version` = '018');

DROP TEMPORARY TABLE `_migration_018_affected_user`;

COMMIT;
