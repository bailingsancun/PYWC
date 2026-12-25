USE `cloud_shadow_v2`;

ALTER TABLE `email_verification_challenge`
  COMMENT = '邮箱所有权验证的一次性安全挑战';

INSERT INTO `schema_migration` (`version`, `description`)
SELECT '008', '补充邮箱验证挑战表的中文职责注释'
WHERE NOT EXISTS (
  SELECT 1 FROM `schema_migration` WHERE `version` = '008'
);
