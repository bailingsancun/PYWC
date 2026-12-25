USE `cloud_shadow_v2`;

CREATE TABLE `email_verification_challenge` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '表内自增内部主键',
  `public_id` binary(16) NOT NULL COMMENT '应用生成的 UUIDv7 对外标识',
  `user_id` bigint unsigned NOT NULL COMMENT '关联平台用户内部主键',
  `token_hash` binary(32) NOT NULL COMMENT '一次性邮箱验证令牌的 SHA-256 摘要',
  `expires_at` datetime(3) NOT NULL COMMENT '挑战失效时间（UTC）',
  `consumed_at` datetime(3) NULL COMMENT '挑战成功消费时间（UTC）',
  `attempt_count` int unsigned NOT NULL DEFAULT 0 COMMENT '失败验证尝试次数',
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '记录创建时间（UTC）',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_email_verification_challenge_public_id` (`public_id`),
  UNIQUE KEY `uk_email_verification_challenge_token_hash` (`token_hash`),
  KEY `idx_email_verification_challenge_user` (`user_id`,`expires_at`),
  CONSTRAINT `fk_email_verification_challenge_user` FOREIGN KEY (`user_id`) REFERENCES `user_account` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO `schema_migration` (`version`,`description`) VALUES
  ('004','增加邮箱验证一次性挑战');
