-- 皮影云幕 小程序用户表（登录 / 订阅 / 场景码）
-- 由服务启动时自动执行；若数据库账号无建表权限，请手动执行本文件：
--   mysql -u<user> -p <dbname> < server/sql/wechat_app.sql
--
-- 注意：这三张表与展馆只读数据（shadow_* / regions）无关，AI 服务仍然只读。

CREATE TABLE IF NOT EXISTS `app_user` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `openid` VARCHAR(64) NOT NULL COMMENT '微信 openid',
  `unionid` VARCHAR(64) NOT NULL DEFAULT '' COMMENT '微信 unionid',
  `nickname` VARCHAR(64) NOT NULL DEFAULT '' COMMENT '昵称',
  `avatar_url` VARCHAR(512) NOT NULL DEFAULT '' COMMENT '头像地址',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `last_login_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_app_user_openid` (`openid`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='小程序用户（统一身份）';

CREATE TABLE IF NOT EXISTS `app_subscribe_log` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `template_id` VARCHAR(128) NOT NULL,
  `page` VARCHAR(255) NOT NULL DEFAULT '',
  `status` ENUM('accepted','rejected','mock') NOT NULL DEFAULT 'accepted',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_sub_user` (`user_id`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='订阅消息发送记录';

CREATE TABLE IF NOT EXISTS `app_qr_scene` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `scene` VARCHAR(32) NOT NULL,
  `target_page` VARCHAR(128) NOT NULL DEFAULT 'pages-v2/entry/entry',
  `note` VARCHAR(128) NOT NULL DEFAULT '',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_qr_scene` (`scene`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='带参小程序码场景';
