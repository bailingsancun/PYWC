/**
 * 实现功能：小程序用户库（可写连接池）与建表
 * 职责：与 AI 只读连接池（src/db.js）隔离——本模块需要写权限，只操作 app_* 表：
 *         app_user（统一身份）、app_subscribe_log（订阅记录）、app_qr_scene（场景码）。
 *       启动时 ensureAppSchema 自动建表（CREATE TABLE IF NOT EXISTS），失败由调用方降级提示。
 * 接口/函数清单：
 *   - createAppDb(config)：可写连接池
 *   - ensureAppSchema(pool)：建表
 */
import mysql from 'mysql2/promise';

export const createAppDb = (config) => mysql.createPool({
  host: config.DB_HOST,
  port: config.DB_PORT,
  user: config.DB_USER,
  password: config.DB_PASSWORD,
  database: config.DB_NAME,
  charset: 'utf8mb4_unicode_ci',
  waitForConnections: true,
  connectionLimit: 4,
  maxIdle: 4,
  idleTimeout: 60000,
  queueLimit: 0,
  enableKeepAlive: true,
  dateStrings: true,
});

export const APP_SCHEMA_SQL = [
  `CREATE TABLE IF NOT EXISTS \`app_user\` (
    \`id\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`openid\` VARCHAR(64) NOT NULL COMMENT '微信 openid',
    \`unionid\` VARCHAR(64) NOT NULL DEFAULT '' COMMENT '微信 unionid',
    \`nickname\` VARCHAR(64) NOT NULL DEFAULT '' COMMENT '昵称',
    \`avatar_url\` VARCHAR(512) NOT NULL DEFAULT '' COMMENT '头像地址',
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    \`last_login_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`uk_app_user_openid\` (\`openid\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='小程序用户（统一身份）'`,
  `CREATE TABLE IF NOT EXISTS \`app_subscribe_log\` (
    \`id\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`user_id\` BIGINT UNSIGNED NOT NULL,
    \`template_id\` VARCHAR(128) NOT NULL,
    \`page\` VARCHAR(255) NOT NULL DEFAULT '',
    \`status\` ENUM('accepted','rejected','mock') NOT NULL DEFAULT 'accepted',
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (\`id\`),
    KEY \`idx_sub_user\` (\`user_id\`, \`created_at\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='订阅消息发送记录'`,
  `CREATE TABLE IF NOT EXISTS \`app_qr_scene\` (
    \`id\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`scene\` VARCHAR(32) NOT NULL,
    \`target_page\` VARCHAR(128) NOT NULL DEFAULT 'pages-v2/entry/entry',
    \`note\` VARCHAR(128) NOT NULL DEFAULT '',
    \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`uk_qr_scene\` (\`scene\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='带参小程序码场景'`,
];

export const ensureAppSchema = async (pool) => {
  for (const sql of APP_SCHEMA_SQL) {
    await pool.query(sql);
  }
};
