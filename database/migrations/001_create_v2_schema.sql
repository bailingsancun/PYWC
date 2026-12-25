USE `cloud_shadow_v2`;

SET NAMES utf8mb4;
SET time_zone = '+00:00';

CREATE TABLE `lifecycle_status` (
  `code` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '生命周期状态机器代码',
  `label` varchar(64) NOT NULL COMMENT '面向用户的显示名称',
  PRIMARY KEY (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `review_status` (
  `code` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '审核状态机器代码',
  `label` varchar(64) NOT NULL COMMENT '面向用户的显示名称',
  PRIMARY KEY (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `rights_status` (
  `code` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '权利状态机器代码',
  `label` varchar(64) NOT NULL COMMENT '面向用户的显示名称',
  PRIMARY KEY (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `visibility_scope` (
  `code` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '可见范围机器代码',
  `label` varchar(64) NOT NULL COMMENT '面向用户的显示名称',
  PRIMARY KEY (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `publication_status` (
  `code` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '发布状态机器代码',
  `label` varchar(64) NOT NULL COMMENT '面向用户的显示名称',
  PRIMARY KEY (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `processing_status` (
  `code` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '处理状态机器代码',
  `label` varchar(64) NOT NULL COMMENT '面向用户的显示名称',
  PRIMARY KEY (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `staging_status` (
  `code` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '暂存处理状态机器代码',
  `label` varchar(64) NOT NULL COMMENT '面向用户的显示名称',
  PRIMARY KEY (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `issue_severity` (
  `code` varchar(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '问题严重程度机器代码',
  `label` varchar(64) NOT NULL COMMENT '面向用户的显示名称',
  PRIMARY KEY (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `resource_type` (
  `code` varchar(48) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '统一资源类型机器代码',
  `label` varchar(64) NOT NULL COMMENT '面向用户的显示名称',
  PRIMARY KEY (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `delivery_channel` (
  `code` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '交付渠道机器代码',
  `label` varchar(64) NOT NULL COMMENT '面向用户的显示名称',
  `is_public` tinyint(1) NOT NULL DEFAULT 0 COMMENT '渠道是否面向公众',
  PRIMARY KEY (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `schema_migration` (
  `version` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '迁移版本号',
  `description` varchar(255) NOT NULL COMMENT '业务对象详细说明',
  `checksum_sha256` binary(32) NULL COMMENT '迁移内容的 SHA-256 校验摘要',
  `applied_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '迁移应用时间（UTC）',
  PRIMARY KEY (`version`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `dataset` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '表内自增内部主键',
  `public_id` binary(16) NOT NULL COMMENT '应用生成的 UUIDv7 对外标识',
  `code` varchar(96) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '数据集稳定机器代码',
  `name` varchar(255) NOT NULL COMMENT '业务对象名称',
  `schema_version` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '数据集记录结构版本',
  `owner` varchar(255) NULL COMMENT '数据集责任主体说明',
  `lifecycle_code` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'active' COMMENT '业务对象生命周期状态代码',
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '记录创建时间（UTC）',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_dataset_public_id` (`public_id`),
  UNIQUE KEY `uk_dataset_code` (`code`),
  CONSTRAINT `fk_dataset_lifecycle` FOREIGN KEY (`lifecycle_code`) REFERENCES `lifecycle_status` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `dataset_snapshot` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '表内自增内部主键',
  `public_id` binary(16) NOT NULL COMMENT '应用生成的 UUIDv7 对外标识',
  `dataset_id` bigint unsigned NOT NULL COMMENT '关联数据集内部主键',
  `snapshot_version` varchar(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '数据集快照版本标识',
  `manifest_sha256` binary(32) NOT NULL COMMENT '快照清单的 SHA-256 摘要',
  `record_count` bigint unsigned NOT NULL COMMENT '快照声明的记录数量',
  `byte_count` bigint unsigned NOT NULL COMMENT '内容字节数',
  `captured_at` datetime(3) NOT NULL COMMENT '来源或快照采集时间（UTC）',
  `frozen_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '快照冻结时间（UTC）',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_dataset_snapshot_public_id` (`public_id`),
  UNIQUE KEY `uk_dataset_snapshot_checksum` (`dataset_id`,`manifest_sha256`),
  CONSTRAINT `fk_dataset_snapshot_dataset` FOREIGN KEY (`dataset_id`) REFERENCES `dataset` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `snapshot_file` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '表内自增内部主键',
  `snapshot_id` bigint unsigned NOT NULL COMMENT '关联数据集快照内部主键',
  `relative_path` varchar(1024) NOT NULL COMMENT '快照内的相对文件路径',
  `relative_path_sha256` binary(32) NOT NULL COMMENT '相对路径 UTF-8 字节的 SHA-256 摘要',
  `byte_count` bigint unsigned NOT NULL COMMENT '内容字节数',
  `sha256` binary(32) NOT NULL COMMENT '文件字节内容的 SHA-256 摘要',
  `media_type` varchar(127) CHARACTER SET ascii COLLATE ascii_general_ci NULL COMMENT '标准 MIME 媒体类型',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_snapshot_file_path` (`snapshot_id`,`relative_path_sha256`),
  KEY `idx_snapshot_file_sha256` (`sha256`),
  CONSTRAINT `fk_snapshot_file_snapshot` FOREIGN KEY (`snapshot_id`) REFERENCES `dataset_snapshot` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `import_batch` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '表内自增内部主键',
  `public_id` binary(16) NOT NULL COMMENT '应用生成的 UUIDv7 对外标识',
  `snapshot_id` bigint unsigned NOT NULL COMMENT '关联数据集快照内部主键',
  `importer_version` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '导入程序版本',
  `rule_version` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '数据标准化与映射规则版本',
  `mode` varchar(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '导入执行模式',
  `status_code` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '导入批次处理状态代码',
  `started_at` datetime(3) NOT NULL COMMENT '处理开始时间（UTC）',
  `finished_at` datetime(3) NULL COMMENT '处理完成时间（UTC）',
  `statistics_json` json NULL COMMENT '导入结果统计信息 JSON',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_import_batch_public_id` (`public_id`),
  UNIQUE KEY `uk_import_batch_replay` (`snapshot_id`,`importer_version`,`rule_version`,`mode`),
  CONSTRAINT `fk_import_batch_snapshot` FOREIGN KEY (`snapshot_id`) REFERENCES `dataset_snapshot` (`id`),
  CONSTRAINT `fk_import_batch_status` FOREIGN KEY (`status_code`) REFERENCES `processing_status` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `staging_record` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '表内自增内部主键',
  `batch_id` bigint unsigned NOT NULL COMMENT '所属导入批次内部主键',
  `source_type` varchar(96) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '源数据中的记录类型',
  `source_record_id` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL COMMENT '源数据集中的原始记录标识',
  `raw_payload` json NOT NULL COMMENT '未经改写的源记录载荷 JSON',
  `normalized_payload` json NULL COMMENT '按当前规则标准化后的载荷 JSON',
  `status_code` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '暂存记录处理状态代码',
  `error_count` int unsigned NOT NULL DEFAULT 0 COMMENT '暂存记录关联的错误数量',
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '记录创建时间（UTC）',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_staging_record_source` (`batch_id`,`source_type`,`source_record_id`),
  KEY `idx_staging_record_status` (`status_code`),
  CONSTRAINT `fk_staging_record_batch` FOREIGN KEY (`batch_id`) REFERENCES `import_batch` (`id`),
  CONSTRAINT `fk_staging_record_status` FOREIGN KEY (`status_code`) REFERENCES `staging_status` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `resource` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '表内自增内部主键',
  `public_id` binary(16) NOT NULL COMMENT '应用生成的 UUIDv7 对外标识',
  `resource_type_code` varchar(48) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '统一资源类型机器代码',
  `lifecycle_code` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'active' COMMENT '业务对象生命周期状态代码',
  `review_code` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'draft' COMMENT '内容审核状态代码',
  `visibility_code` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'internal' COMMENT '资源或记录可见范围代码',
  `lock_version` bigint unsigned NOT NULL DEFAULT 0 COMMENT '乐观锁版本号',
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '记录创建时间（UTC）',
  `updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '记录最后更新时间（UTC）',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_resource_public_id` (`public_id`),
  KEY `idx_resource_type_status` (`resource_type_code`,`lifecycle_code`,`review_code`,`visibility_code`),
  CONSTRAINT `fk_resource_type` FOREIGN KEY (`resource_type_code`) REFERENCES `resource_type` (`code`),
  CONSTRAINT `fk_resource_lifecycle` FOREIGN KEY (`lifecycle_code`) REFERENCES `lifecycle_status` (`code`),
  CONSTRAINT `fk_resource_review` FOREIGN KEY (`review_code`) REFERENCES `review_status` (`code`),
  CONSTRAINT `fk_resource_visibility` FOREIGN KEY (`visibility_code`) REFERENCES `visibility_scope` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `legacy_id_map` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '表内自增内部主键',
  `dataset_id` bigint unsigned NOT NULL COMMENT '关联数据集内部主键',
  `source_type` varchar(96) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '源数据中的记录类型',
  `source_record_id` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL COMMENT '源数据集中的原始记录标识',
  `mapping_role` varchar(48) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'primary' COMMENT '一个源记录对应目标资源的映射角色',
  `target_resource_id` bigint unsigned NOT NULL COMMENT '关系或操作指向的统一资源内部主键',
  `decision_note` varchar(1024) NULL COMMENT '映射或审核决定说明',
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '记录创建时间（UTC）',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_legacy_id_map` (`dataset_id`,`source_type`,`source_record_id`,`mapping_role`),
  KEY `idx_legacy_id_map_target` (`target_resource_id`),
  CONSTRAINT `fk_legacy_id_map_dataset` FOREIGN KEY (`dataset_id`) REFERENCES `dataset` (`id`),
  CONSTRAINT `fk_legacy_id_map_resource` FOREIGN KEY (`target_resource_id`) REFERENCES `resource` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `import_issue` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '表内自增内部主键',
  `batch_id` bigint unsigned NOT NULL COMMENT '所属导入批次内部主键',
  `staging_record_id` bigint unsigned NULL COMMENT '关联暂存记录内部主键',
  `severity_code` varchar(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '导入问题严重程度代码',
  `issue_code` varchar(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '导入问题分类机器代码',
  `field_path` varchar(255) NULL COMMENT '原始数据或目标模型字段路径',
  `message` varchar(2048) NOT NULL COMMENT '导入问题可读说明',
  `details_json` json NULL COMMENT '导入异常详细信息 JSON',
  `resolved_at` datetime(3) NULL COMMENT '导入问题解决时间（UTC）',
  PRIMARY KEY (`id`),
  KEY `idx_import_issue_batch` (`batch_id`,`severity_code`,`issue_code`),
  CONSTRAINT `fk_import_issue_batch` FOREIGN KEY (`batch_id`) REFERENCES `import_batch` (`id`),
  CONSTRAINT `fk_import_issue_staging` FOREIGN KEY (`staging_record_id`) REFERENCES `staging_record` (`id`),
  CONSTRAINT `fk_import_issue_severity` FOREIGN KEY (`severity_code`) REFERENCES `issue_severity` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `audit_event` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '表内自增内部主键',
  `event_type` varchar(96) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '审计事件类型机器标识',
  `actor_user_id` bigint unsigned NULL COMMENT '执行操作的用户内部主键',
  `subject_resource_id` bigint unsigned NULL COMMENT '审计事件涉及的统一资源内部主键',
  `request_id` varchar(96) CHARACTER SET ascii COLLATE ascii_bin NULL COMMENT '关联请求链路标识',
  `detail_json` json NULL COMMENT '审计事件详细信息 JSON',
  `occurred_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '审计事件发生时间（UTC）',
  PRIMARY KEY (`id`),
  KEY `idx_audit_event_subject` (`subject_resource_id`,`occurred_at`),
  KEY `idx_audit_event_type_time` (`event_type`,`occurred_at`),
  CONSTRAINT `fk_audit_event_resource` FOREIGN KEY (`subject_resource_id`) REFERENCES `resource` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `source` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '表内自增内部主键',
  `public_id` binary(16) NOT NULL COMMENT '应用生成的 UUIDv7 对外标识',
  `source_code` varchar(96) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '资料来源稳定机器代码',
  `title` varchar(512) NOT NULL COMMENT '资料来源标题',
  `source_type` varchar(96) NOT NULL COMMENT '资料来源类别',
  `publisher` varchar(255) NULL COMMENT '来源发布机构或发布者',
  `canonical_url` varchar(2048) NULL COMMENT '规范来源地址',
  `license_text` varchar(1024) NULL COMMENT '来源页面记录的许可说明',
  `reuse_decision` varchar(255) NULL COMMENT '平台对来源内容复用范围的判断',
  `verification_status` varchar(64) NULL COMMENT '来源核验状态',
  `note` text NULL COMMENT '来源核验与使用补充说明',
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '记录创建时间（UTC）',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_source_public_id` (`public_id`),
  UNIQUE KEY `uk_source_code` (`source_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `source_snapshot` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '表内自增内部主键',
  `public_id` binary(16) NOT NULL COMMENT '应用生成的 UUIDv7 对外标识',
  `source_id` bigint unsigned NOT NULL COMMENT '关联资料来源内部主键',
  `dataset_snapshot_id` bigint unsigned NOT NULL COMMENT '关联数据集快照内部主键',
  `snapshot_file_id` bigint unsigned NULL COMMENT '关联快照文件内部主键',
  `captured_url` varchar(2048) NULL COMMENT '采集时实际访问的地址',
  `captured_at` datetime(3) NOT NULL COMMENT '来源或快照采集时间（UTC）',
  `content_sha256` binary(32) NULL COMMENT '快照内容的 SHA-256 摘要',
  `rights_code` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '素材或来源权利状态代码',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_source_snapshot_public_id` (`public_id`),
  KEY `idx_source_snapshot_source` (`source_id`,`captured_at`),
  CONSTRAINT `fk_source_snapshot_source` FOREIGN KEY (`source_id`) REFERENCES `source` (`id`),
  CONSTRAINT `fk_source_snapshot_dataset` FOREIGN KEY (`dataset_snapshot_id`) REFERENCES `dataset_snapshot` (`id`),
  CONSTRAINT `fk_source_snapshot_file` FOREIGN KEY (`snapshot_file_id`) REFERENCES `snapshot_file` (`id`),
  CONSTRAINT `fk_source_snapshot_rights` FOREIGN KEY (`rights_code`) REFERENCES `rights_status` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `source_excerpt` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '表内自增内部主键',
  `source_id` bigint unsigned NOT NULL COMMENT '关联资料来源内部主键',
  `source_snapshot_id` bigint unsigned NULL COMMENT '关联来源快照内部主键',
  `excerpt_code` varchar(96) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '来源片段稳定机器代码',
  `section_path` varchar(1024) NULL COMMENT '片段在来源中的章节路径',
  `excerpt_text` mediumtext NOT NULL COMMENT '受限保存的来源片段正文',
  `rights_code` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '素材或来源权利状态代码',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_source_excerpt_code` (`excerpt_code`),
  CONSTRAINT `fk_source_excerpt_source` FOREIGN KEY (`source_id`) REFERENCES `source` (`id`),
  CONSTRAINT `fk_source_excerpt_snapshot` FOREIGN KEY (`source_snapshot_id`) REFERENCES `source_snapshot` (`id`),
  CONSTRAINT `fk_source_excerpt_rights` FOREIGN KEY (`rights_code`) REFERENCES `rights_status` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `citation` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '表内自增内部主键',
  `target_resource_id` bigint unsigned NOT NULL COMMENT '关系或操作指向的统一资源内部主键',
  `source_id` bigint unsigned NOT NULL COMMENT '关联资料来源内部主键',
  `source_snapshot_id` bigint unsigned NULL COMMENT '关联来源快照内部主键',
  `locator` varchar(1024) NULL COMMENT '来源页码、章节或定位信息',
  `excerpt` text NULL COMMENT '引用的来源原文摘录',
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '记录创建时间（UTC）',
  PRIMARY KEY (`id`),
  KEY `idx_citation_target` (`target_resource_id`),
  CONSTRAINT `fk_citation_target` FOREIGN KEY (`target_resource_id`) REFERENCES `resource` (`id`),
  CONSTRAINT `fk_citation_source` FOREIGN KEY (`source_id`) REFERENCES `source` (`id`),
  CONSTRAINT `fk_citation_snapshot` FOREIGN KEY (`source_snapshot_id`) REFERENCES `source_snapshot` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `claim` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '表内自增内部主键',
  `target_resource_id` bigint unsigned NOT NULL COMMENT '关系或操作指向的统一资源内部主键',
  `field_path` varchar(255) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '原始数据或目标模型字段路径',
  `value_json` json NOT NULL COMMENT '事实主张的结构化值 JSON',
  `source_id` bigint unsigned NOT NULL COMMENT '关联资料来源内部主键',
  `review_code` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'draft' COMMENT '内容审核状态代码',
  `is_selected` tinyint(1) NOT NULL DEFAULT 0 COMMENT '事实主张是否被编辑选用',
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '记录创建时间（UTC）',
  PRIMARY KEY (`id`),
  KEY `idx_claim_target_field` (`target_resource_id`,`field_path`),
  CONSTRAINT `fk_claim_target` FOREIGN KEY (`target_resource_id`) REFERENCES `resource` (`id`),
  CONSTRAINT `fk_claim_source` FOREIGN KEY (`source_id`) REFERENCES `source` (`id`),
  CONSTRAINT `fk_claim_review` FOREIGN KEY (`review_code`) REFERENCES `review_status` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `storage_provider` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '表内自增内部主键',
  `code` varchar(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '存储提供方稳定机器代码',
  `provider_kind` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '存储提供方类型',
  `root_config_key` varchar(96) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '存储根位置的运行时配置键',
  `lifecycle_code` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'active' COMMENT '业务对象生命周期状态代码',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_storage_provider_code` (`code`),
  CONSTRAINT `fk_storage_provider_lifecycle` FOREIGN KEY (`lifecycle_code`) REFERENCES `lifecycle_status` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `storage_object` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '表内自增内部主键',
  `public_id` binary(16) NOT NULL COMMENT '应用生成的 UUIDv7 对外标识',
  `sha256` binary(32) NOT NULL COMMENT '文件字节内容的 SHA-256 摘要',
  `byte_count` bigint unsigned NOT NULL COMMENT '内容字节数',
  `media_type` varchar(127) CHARACTER SET ascii COLLATE ascii_general_ci NULL COMMENT '标准 MIME 媒体类型',
  `file_extension` varchar(16) CHARACTER SET ascii COLLATE ascii_general_ci NULL COMMENT '不含点号的文件扩展名',
  `width` int unsigned NULL COMMENT '媒体像素宽度',
  `height` int unsigned NULL COMMENT '媒体像素高度',
  `duration_ms` bigint unsigned NULL COMMENT '媒体时长（毫秒）',
  `technical_metadata` json NULL COMMENT '媒体探测得到的技术元数据 JSON',
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '记录创建时间（UTC）',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_storage_object_public_id` (`public_id`),
  UNIQUE KEY `uk_storage_object_sha256` (`sha256`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `storage_location` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '表内自增内部主键',
  `storage_object_id` bigint unsigned NOT NULL COMMENT '关联文件字节对象内部主键',
  `provider_id` bigint unsigned NOT NULL COMMENT '关联存储提供方内部主键',
  `storage_key` varchar(1024) NOT NULL COMMENT '存储提供方内的相对对象键',
  `storage_key_sha256` binary(32) NOT NULL COMMENT '存储键 UTF-8 字节的 SHA-256 摘要',
  `visibility_code` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'internal' COMMENT '资源或记录可见范围代码',
  `lifecycle_code` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'active' COMMENT '业务对象生命周期状态代码',
  `is_primary` tinyint(1) NOT NULL DEFAULT 0 COMMENT '是否为文件对象的首选存储位置',
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '记录创建时间（UTC）',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_storage_location_key` (`provider_id`,`storage_key_sha256`),
  KEY `idx_storage_location_object` (`storage_object_id`,`lifecycle_code`),
  CONSTRAINT `fk_storage_location_object` FOREIGN KEY (`storage_object_id`) REFERENCES `storage_object` (`id`),
  CONSTRAINT `fk_storage_location_provider` FOREIGN KEY (`provider_id`) REFERENCES `storage_provider` (`id`),
  CONSTRAINT `fk_storage_location_visibility` FOREIGN KEY (`visibility_code`) REFERENCES `visibility_scope` (`code`),
  CONSTRAINT `fk_storage_location_lifecycle` FOREIGN KEY (`lifecycle_code`) REFERENCES `lifecycle_status` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `license_definition` (
  `code` varchar(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '许可协议稳定机器代码',
  `name` varchar(255) NOT NULL COMMENT '业务对象名称',
  `canonical_url` varchar(2048) NULL COMMENT '规范来源地址',
  `attribution_required` tinyint(1) NOT NULL DEFAULT 0 COMMENT '许可是否强制署名',
  `share_alike` tinyint(1) NOT NULL DEFAULT 0 COMMENT '许可是否要求相同方式共享',
  PRIMARY KEY (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `asset` (
  `resource_id` bigint unsigned NOT NULL COMMENT '关联统一资源内部主键',
  `asset_kind` varchar(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '素材媒体类别',
  `title` varchar(512) NULL COMMENT '素材内部标题',
  `license_code` varchar(64) CHARACTER SET ascii COLLATE ascii_bin NULL COMMENT '关联许可协议机器代码',
  `alt_text_status` varchar(64) NULL COMMENT '无障碍替代文本编写状态',
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '记录创建时间（UTC）',
  PRIMARY KEY (`resource_id`),
  KEY `idx_asset_kind` (`asset_kind`),
  CONSTRAINT `fk_asset_resource` FOREIGN KEY (`resource_id`) REFERENCES `resource` (`id`),
  CONSTRAINT `fk_asset_license` FOREIGN KEY (`license_code`) REFERENCES `license_definition` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `asset_file` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '表内自增内部主键',
  `asset_id` bigint unsigned NOT NULL COMMENT '关联素材资源内部主键',
  `storage_object_id` bigint unsigned NOT NULL COMMENT '关联文件字节对象内部主键',
  `file_role` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '文件在逻辑素材中的角色',
  `sort_order` int NOT NULL DEFAULT 0 COMMENT '同组记录的升序排列值',
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '记录创建时间（UTC）',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_asset_file_role` (`asset_id`,`storage_object_id`,`file_role`),
  KEY `idx_asset_file_object` (`storage_object_id`),
  CONSTRAINT `fk_asset_file_asset` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`resource_id`),
  CONSTRAINT `fk_asset_file_object` FOREIGN KEY (`storage_object_id`) REFERENCES `storage_object` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `asset_source` (
  `asset_id` bigint unsigned NOT NULL COMMENT '关联素材资源内部主键',
  `source_id` bigint unsigned NOT NULL COMMENT '关联资料来源内部主键',
  `source_role` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'origin' COMMENT '来源对素材的证据角色',
  `source_page_url` varchar(2048) NULL COMMENT '素材在来源站点的具体页面地址',
  PRIMARY KEY (`asset_id`,`source_id`,`source_role`),
  CONSTRAINT `fk_asset_source_asset` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`resource_id`),
  CONSTRAINT `fk_asset_source_source` FOREIGN KEY (`source_id`) REFERENCES `source` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `asset_usage_hint` (
  `asset_id` bigint unsigned NOT NULL COMMENT '关联素材资源内部主键',
  `usage_code` varchar(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '素材建议使用场景机器代码',
  PRIMARY KEY (`asset_id`,`usage_code`),
  CONSTRAINT `fk_asset_usage_hint_asset` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`resource_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `asset_tag` (
  `asset_id` bigint unsigned NOT NULL COMMENT '关联素材资源内部主键',
  `namespace` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '分类或标签命名空间',
  `tag_value` varchar(255) NOT NULL COMMENT '内部素材标签值',
  PRIMARY KEY (`asset_id`,`namespace`,`tag_value`),
  CONSTRAINT `fk_asset_tag_asset` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`resource_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `rendition_profile` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '表内自增内部主键',
  `code` varchar(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '媒体派生规格稳定机器代码',
  `media_kind` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '派生媒体类别',
  `constraints_json` json NOT NULL COMMENT '派生规格约束 JSON',
  `lifecycle_code` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'active' COMMENT '业务对象生命周期状态代码',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_rendition_profile_code` (`code`),
  CONSTRAINT `fk_rendition_profile_lifecycle` FOREIGN KEY (`lifecycle_code`) REFERENCES `lifecycle_status` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `rendition` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '表内自增内部主键',
  `asset_id` bigint unsigned NOT NULL COMMENT '关联素材资源内部主键',
  `profile_id` bigint unsigned NOT NULL COMMENT '关联派生规格内部主键',
  `storage_object_id` bigint unsigned NOT NULL COMMENT '关联文件字节对象内部主键',
  `source_asset_file_id` bigint unsigned NOT NULL COMMENT '生成派生版本所用源文件内部主键',
  `processor_version` varchar(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '媒体处理器版本',
  `parameters_json` json NOT NULL COMMENT '实际派生处理参数 JSON',
  `status_code` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '媒体派生处理状态代码',
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '记录创建时间（UTC）',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_rendition_identity` (`asset_id`,`profile_id`,`storage_object_id`),
  CONSTRAINT `fk_rendition_asset` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`resource_id`),
  CONSTRAINT `fk_rendition_profile` FOREIGN KEY (`profile_id`) REFERENCES `rendition_profile` (`id`),
  CONSTRAINT `fk_rendition_object` FOREIGN KEY (`storage_object_id`) REFERENCES `storage_object` (`id`),
  CONSTRAINT `fk_rendition_source_file` FOREIGN KEY (`source_asset_file_id`) REFERENCES `asset_file` (`id`),
  CONSTRAINT `fk_rendition_status` FOREIGN KEY (`status_code`) REFERENCES `processing_status` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `media_binding` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '表内自增内部主键',
  `target_resource_id` bigint unsigned NOT NULL COMMENT '关系或操作指向的统一资源内部主键',
  `asset_id` bigint unsigned NOT NULL COMMENT '关联素材资源内部主键',
  `binding_role` varchar(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '素材在目标资源中的语义角色',
  `caption` text NULL COMMENT '素材绑定说明或图注',
  `sort_order` int NOT NULL DEFAULT 0 COMMENT '同组记录的升序排列值',
  `focal_point_json` json NULL COMMENT '媒体裁切焦点坐标 JSON',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_media_binding` (`target_resource_id`,`asset_id`,`binding_role`,`sort_order`),
  CONSTRAINT `fk_media_binding_target` FOREIGN KEY (`target_resource_id`) REFERENCES `resource` (`id`),
  CONSTRAINT `fk_media_binding_asset` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`resource_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `rights_statement` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '表内自增内部主键',
  `source_id` bigint unsigned NOT NULL COMMENT '关联资料来源内部主键',
  `statement_text` text NOT NULL COMMENT '来源权利声明原文',
  `license_code` varchar(64) CHARACTER SET ascii COLLATE ascii_bin NULL COMMENT '关联许可协议机器代码',
  `captured_at` datetime(3) NOT NULL COMMENT '来源或快照采集时间（UTC）',
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_rights_statement_source` FOREIGN KEY (`source_id`) REFERENCES `source` (`id`),
  CONSTRAINT `fk_rights_statement_license` FOREIGN KEY (`license_code`) REFERENCES `license_definition` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `rights_decision` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '表内自增内部主键',
  `asset_id` bigint unsigned NOT NULL COMMENT '关联素材资源内部主键',
  `rights_code` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '素材或来源权利状态代码',
  `decision_basis` varchar(2048) NOT NULL COMMENT '权利决定依据',
  `valid_from` datetime(3) NULL COMMENT '授权或决定生效时间（UTC）',
  `valid_until` datetime(3) NULL COMMENT '授权或决定失效时间（UTC）',
  `decided_at` datetime(3) NOT NULL COMMENT '审核或权利决定时间（UTC）',
  PRIMARY KEY (`id`),
  KEY `idx_rights_decision_asset` (`asset_id`,`decided_at`),
  CONSTRAINT `fk_rights_decision_asset` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`resource_id`),
  CONSTRAINT `fk_rights_decision_status` FOREIGN KEY (`rights_code`) REFERENCES `rights_status` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `attribution_requirement` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '表内自增内部主键',
  `asset_id` bigint unsigned NOT NULL COMMENT '关联素材资源内部主键',
  `attribution_text` text NOT NULL COMMENT '使用素材时要求展示的署名文本',
  `attribution_url` varchar(2048) NULL COMMENT '署名应指向的来源地址',
  `is_required` tinyint(1) NOT NULL COMMENT '署名要求是否必须执行',
  PRIMARY KEY (`id`),
  KEY `idx_attribution_asset` (`asset_id`),
  CONSTRAINT `fk_attribution_asset` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`resource_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `permission_grant` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '表内自增内部主键',
  `target_resource_id` bigint unsigned NOT NULL COMMENT '关系或操作指向的统一资源内部主键',
  `source_id` bigint unsigned NULL COMMENT '关联资料来源内部主键',
  `grant_type` varchar(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '单独许可授权类型',
  `scope_text` varchar(2048) NOT NULL COMMENT '授权允许的用途与渠道范围',
  `valid_from` datetime(3) NULL COMMENT '授权或决定生效时间（UTC）',
  `valid_until` datetime(3) NULL COMMENT '授权或决定失效时间（UTC）',
  `evidence_reference` varchar(1024) NULL COMMENT '授权证据文件或来源引用',
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_permission_grant_target` FOREIGN KEY (`target_resource_id`) REFERENCES `resource` (`id`),
  CONSTRAINT `fk_permission_grant_source` FOREIGN KEY (`source_id`) REFERENCES `source` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `knowledge_entity` (
  `resource_id` bigint unsigned NOT NULL COMMENT '关联统一资源内部主键',
  `canonical_name` varchar(512) NOT NULL COMMENT '实体规范名称',
  `language_code` varchar(16) CHARACTER SET ascii COLLATE ascii_general_ci NOT NULL DEFAULT 'zh-Hans' COMMENT '内容语言代码',
  `summary` text NULL COMMENT '文化实体内容摘要',
  PRIMARY KEY (`resource_id`),
  KEY `idx_knowledge_entity_name` (`canonical_name`(191)),
  CONSTRAINT `fk_knowledge_entity_resource` FOREIGN KEY (`resource_id`) REFERENCES `resource` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `entity_name` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '表内自增内部主键',
  `entity_id` bigint unsigned NOT NULL COMMENT '关联文化知识实体内部主键',
  `name_type` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '实体名称类型',
  `language_code` varchar(16) CHARACTER SET ascii COLLATE ascii_general_ci NOT NULL COMMENT '内容语言代码',
  `name` varchar(512) NOT NULL COMMENT '业务对象名称',
  `is_preferred` tinyint(1) NOT NULL DEFAULT 0 COMMENT '名称是否为该语言首选名称',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_entity_name` (`entity_id`,`name_type`,`language_code`,`name`(191)),
  CONSTRAINT `fk_entity_name_entity` FOREIGN KEY (`entity_id`) REFERENCES `knowledge_entity` (`resource_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `entity_identifier` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '表内自增内部主键',
  `entity_id` bigint unsigned NOT NULL COMMENT '关联文化知识实体内部主键',
  `identifier_scheme` varchar(96) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '外部标识所属体系',
  `issuing_organization_id` bigint unsigned NULL COMMENT '标识签发机构资源内部主键',
  `identifier_value` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL COMMENT '外部标识原始值',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_entity_identifier` (`entity_id`,`identifier_scheme`,`identifier_value`),
  CONSTRAINT `fk_entity_identifier_entity` FOREIGN KEY (`entity_id`) REFERENCES `knowledge_entity` (`resource_id`),
  CONSTRAINT `fk_entity_identifier_issuer` FOREIGN KEY (`issuing_organization_id`) REFERENCES `knowledge_entity` (`resource_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `place` (
  `resource_id` bigint unsigned NOT NULL COMMENT '关联统一资源内部主键',
  `place_kind` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'region_label' COMMENT '地域层级或地点类型',
  `parent_place_id` bigint unsigned NULL COMMENT '上级地域资源内部主键',
  `standard_code` varchar(64) CHARACTER SET ascii COLLATE ascii_bin NULL COMMENT '地域采用的标准行政或地理代码',
  PRIMARY KEY (`resource_id`),
  UNIQUE KEY `uk_place_standard_code` (`standard_code`),
  CONSTRAINT `fk_place_entity` FOREIGN KEY (`resource_id`) REFERENCES `knowledge_entity` (`resource_id`),
  CONSTRAINT `fk_place_parent` FOREIGN KEY (`parent_place_id`) REFERENCES `place` (`resource_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `tradition` (
  `resource_id` bigint unsigned NOT NULL COMMENT '关联统一资源内部主键',
  `tradition_code` varchar(96) CHARACTER SET ascii COLLATE ascii_bin NULL COMMENT '皮影流派稳定机器代码',
  `primary_place_id` bigint unsigned NULL COMMENT '主要关联地域资源内部主键',
  PRIMARY KEY (`resource_id`),
  UNIQUE KEY `uk_tradition_code` (`tradition_code`),
  CONSTRAINT `fk_tradition_entity` FOREIGN KEY (`resource_id`) REFERENCES `knowledge_entity` (`resource_id`),
  CONSTRAINT `fk_tradition_place` FOREIGN KEY (`primary_place_id`) REFERENCES `place` (`resource_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `person` (
  `resource_id` bigint unsigned NOT NULL COMMENT '关联统一资源内部主键',
  `primary_place_id` bigint unsigned NULL COMMENT '主要关联地域资源内部主键',
  `portrait_rights_code` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'unknown' COMMENT '人物肖像素材权利状态代码',
  `interview_rights_code` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'unknown' COMMENT '人物采访材料权利状态代码',
  PRIMARY KEY (`resource_id`),
  CONSTRAINT `fk_person_entity` FOREIGN KEY (`resource_id`) REFERENCES `knowledge_entity` (`resource_id`),
  CONSTRAINT `fk_person_place` FOREIGN KEY (`primary_place_id`) REFERENCES `place` (`resource_id`),
  CONSTRAINT `fk_person_portrait_rights` FOREIGN KEY (`portrait_rights_code`) REFERENCES `rights_status` (`code`),
  CONSTRAINT `fk_person_interview_rights` FOREIGN KEY (`interview_rights_code`) REFERENCES `rights_status` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `person_role` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '表内自增内部主键',
  `person_id` bigint unsigned NOT NULL COMMENT '关联文化人物资源内部主键',
  `role_name` varchar(255) NOT NULL COMMENT '人物或剧目中的业务角色名称',
  `source_id` bigint unsigned NULL COMMENT '关联资料来源内部主键',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_person_role` (`person_id`,`role_name`),
  CONSTRAINT `fk_person_role_person` FOREIGN KEY (`person_id`) REFERENCES `person` (`resource_id`),
  CONSTRAINT `fk_person_role_source` FOREIGN KEY (`source_id`) REFERENCES `source` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `organization` (
  `resource_id` bigint unsigned NOT NULL COMMENT '关联统一资源内部主键',
  `organization_type` varchar(96) NULL COMMENT '机构业务类型',
  `primary_place_id` bigint unsigned NULL COMMENT '主要关联地域资源内部主键',
  `official_url` varchar(2048) NULL COMMENT '机构官方网站地址',
  PRIMARY KEY (`resource_id`),
  CONSTRAINT `fk_organization_entity` FOREIGN KEY (`resource_id`) REFERENCES `knowledge_entity` (`resource_id`),
  CONSTRAINT `fk_organization_place` FOREIGN KEY (`primary_place_id`) REFERENCES `place` (`resource_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `play` (
  `resource_id` bigint unsigned NOT NULL COMMENT '关联统一资源内部主键',
  `primary_place_id` bigint unsigned NULL COMMENT '主要关联地域资源内部主键',
  `script_status` varchar(64) NULL COMMENT '剧本资料完备状态',
  `version_status` varchar(64) NULL COMMENT '剧目版本资料完备状态',
  PRIMARY KEY (`resource_id`),
  CONSTRAINT `fk_play_entity` FOREIGN KEY (`resource_id`) REFERENCES `knowledge_entity` (`resource_id`),
  CONSTRAINT `fk_play_place` FOREIGN KEY (`primary_place_id`) REFERENCES `place` (`resource_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `play_version` (
  `resource_id` bigint unsigned NOT NULL COMMENT '关联统一资源内部主键',
  `play_id` bigint unsigned NOT NULL COMMENT '所属传统剧目资源内部主键',
  `version_label` varchar(255) NOT NULL COMMENT '剧目版本名称或说明',
  `place_id` bigint unsigned NULL COMMENT '关联地域资源内部主键',
  `performance_date` date NULL COMMENT '该剧目版本的演出日期',
  PRIMARY KEY (`resource_id`),
  CONSTRAINT `fk_play_version_entity` FOREIGN KEY (`resource_id`) REFERENCES `knowledge_entity` (`resource_id`),
  CONSTRAINT `fk_play_version_play` FOREIGN KEY (`play_id`) REFERENCES `play` (`resource_id`),
  CONSTRAINT `fk_play_version_place` FOREIGN KEY (`place_id`) REFERENCES `place` (`resource_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `cultural_character` (
  `resource_id` bigint unsigned NOT NULL COMMENT '关联统一资源内部主键',
  `primary_play_id` bigint unsigned NULL COMMENT '角色主要所属剧目资源内部主键',
  `character_type` varchar(96) NULL COMMENT '文化角色类型',
  PRIMARY KEY (`resource_id`),
  CONSTRAINT `fk_cultural_character_entity` FOREIGN KEY (`resource_id`) REFERENCES `knowledge_entity` (`resource_id`),
  CONSTRAINT `fk_cultural_character_play` FOREIGN KEY (`primary_play_id`) REFERENCES `play` (`resource_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `play_role` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '表内自增内部主键',
  `play_version_id` bigint unsigned NOT NULL COMMENT '关联剧目版本资源内部主键',
  `character_id` bigint unsigned NULL COMMENT '关联文化角色资源内部主键',
  `role_name` varchar(255) NOT NULL COMMENT '人物或剧目中的业务角色名称',
  `role_order` int NOT NULL DEFAULT 0 COMMENT '剧目角色展示顺序',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_play_role` (`play_version_id`,`role_name`),
  CONSTRAINT `fk_play_role_version` FOREIGN KEY (`play_version_id`) REFERENCES `play_version` (`resource_id`),
  CONSTRAINT `fk_play_role_character` FOREIGN KEY (`character_id`) REFERENCES `cultural_character` (`resource_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `cultural_object` (
  `resource_id` bigint unsigned NOT NULL COMMENT '关联统一资源内部主键',
  `holding_organization_id` bigint unsigned NULL COMMENT '当前收藏机构资源内部主键',
  `primary_place_id` bigint unsigned NULL COMMENT '主要关联地域资源内部主键',
  `date_label` varchar(255) NULL COMMENT '无法精确结构化的年代说明',
  `culture_label` varchar(255) NULL COMMENT '藏品文化或地域标签',
  `medium_text` text NULL COMMENT '藏品材质与制作媒介说明',
  `dimensions_text` text NULL COMMENT '藏品尺寸原始文本',
  `department` varchar(255) NULL COMMENT '藏品所属馆藏部门',
  `credit_line` text NULL COMMENT '藏品收藏或捐赠说明',
  PRIMARY KEY (`resource_id`),
  CONSTRAINT `fk_cultural_object_entity` FOREIGN KEY (`resource_id`) REFERENCES `knowledge_entity` (`resource_id`),
  CONSTRAINT `fk_cultural_object_org` FOREIGN KEY (`holding_organization_id`) REFERENCES `organization` (`resource_id`),
  CONSTRAINT `fk_cultural_object_place` FOREIGN KEY (`primary_place_id`) REFERENCES `place` (`resource_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `object_identifier` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '表内自增内部主键',
  `object_id` bigint unsigned NOT NULL COMMENT '关联文化藏品资源内部主键',
  `identifier_scheme` varchar(96) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '外部标识所属体系',
  `identifier_value` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL COMMENT '外部标识原始值',
  `issuing_organization_id` bigint unsigned NULL COMMENT '标识签发机构资源内部主键',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_object_identifier` (`identifier_scheme`,`issuing_organization_id`,`identifier_value`),
  CONSTRAINT `fk_object_identifier_object` FOREIGN KEY (`object_id`) REFERENCES `cultural_object` (`resource_id`),
  CONSTRAINT `fk_object_identifier_org` FOREIGN KEY (`issuing_organization_id`) REFERENCES `organization` (`resource_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `craft_process` (
  `resource_id` bigint unsigned NOT NULL COMMENT '关联统一资源内部主键',
  `tradition_id` bigint unsigned NULL COMMENT '关联皮影流派资源内部主键',
  PRIMARY KEY (`resource_id`),
  CONSTRAINT `fk_craft_process_entity` FOREIGN KEY (`resource_id`) REFERENCES `knowledge_entity` (`resource_id`),
  CONSTRAINT `fk_craft_process_tradition` FOREIGN KEY (`tradition_id`) REFERENCES `tradition` (`resource_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `craft_step` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '表内自增内部主键',
  `process_id` bigint unsigned NOT NULL COMMENT '所属制作工艺资源内部主键',
  `step_order` int unsigned NOT NULL COMMENT '工艺步骤顺序',
  `name` varchar(255) NOT NULL COMMENT '工艺步骤名称',
  `description` text NULL COMMENT '业务对象详细说明',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_craft_step_order` (`process_id`,`step_order`),
  CONSTRAINT `fk_craft_step_process` FOREIGN KEY (`process_id`) REFERENCES `craft_process` (`resource_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `historical_event` (
  `resource_id` bigint unsigned NOT NULL COMMENT '关联统一资源内部主键',
  `start_year` int NULL COMMENT '历史事件开始年份',
  `end_year` int NULL COMMENT '历史事件结束年份',
  `date_label` varchar(255) NULL COMMENT '无法精确结构化的年代说明',
  `primary_place_id` bigint unsigned NULL COMMENT '主要关联地域资源内部主键',
  PRIMARY KEY (`resource_id`),
  CONSTRAINT `fk_historical_event_entity` FOREIGN KEY (`resource_id`) REFERENCES `knowledge_entity` (`resource_id`),
  CONSTRAINT `fk_historical_event_place` FOREIGN KEY (`primary_place_id`) REFERENCES `place` (`resource_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `heritage_project` (
  `resource_id` bigint unsigned NOT NULL COMMENT '关联统一资源内部主键',
  `registration_scheme` varchar(96) NULL COMMENT '保护项目登记体系',
  `registration_value` varchar(255) NULL COMMENT '保护项目登记编号',
  `primary_place_id` bigint unsigned NULL COMMENT '主要关联地域资源内部主键',
  PRIMARY KEY (`resource_id`),
  CONSTRAINT `fk_heritage_project_entity` FOREIGN KEY (`resource_id`) REFERENCES `knowledge_entity` (`resource_id`),
  CONSTRAINT `fk_heritage_project_place` FOREIGN KEY (`primary_place_id`) REFERENCES `place` (`resource_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `cultural_event` (
  `resource_id` bigint unsigned NOT NULL COMMENT '关联统一资源内部主键',
  `event_type` varchar(96) NULL COMMENT '文化活动类型机器标识',
  `primary_place_id` bigint unsigned NULL COMMENT '主要关联地域资源内部主键',
  `starts_at` datetime(3) NULL COMMENT '业务有效期开始时间（UTC）',
  `ends_at` datetime(3) NULL COMMENT '业务有效期结束时间（UTC）',
  `object_count` int unsigned NULL COMMENT '活动关联实物数量',
  PRIMARY KEY (`resource_id`),
  CONSTRAINT `fk_cultural_event_entity` FOREIGN KEY (`resource_id`) REFERENCES `knowledge_entity` (`resource_id`),
  CONSTRAINT `fk_cultural_event_place` FOREIGN KEY (`primary_place_id`) REFERENCES `place` (`resource_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `entity_relation` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '表内自增内部主键',
  `public_id` binary(16) NOT NULL COMMENT '应用生成的 UUIDv7 对外标识',
  `from_entity_id` bigint unsigned NOT NULL COMMENT '关系起点文化实体内部主键',
  `relation_type` varchar(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '文化实体关系类型机器标识',
  `to_entity_id` bigint unsigned NOT NULL COMMENT '关系终点文化实体内部主键',
  `source_id` bigint unsigned NULL COMMENT '关联资料来源内部主键',
  `review_code` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'draft' COMMENT '内容审核状态代码',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_entity_relation_public_id` (`public_id`),
  UNIQUE KEY `uk_entity_relation_edge` (`from_entity_id`,`relation_type`,`to_entity_id`),
  CONSTRAINT `fk_entity_relation_from` FOREIGN KEY (`from_entity_id`) REFERENCES `knowledge_entity` (`resource_id`),
  CONSTRAINT `fk_entity_relation_to` FOREIGN KEY (`to_entity_id`) REFERENCES `knowledge_entity` (`resource_id`),
  CONSTRAINT `fk_entity_relation_source` FOREIGN KEY (`source_id`) REFERENCES `source` (`id`),
  CONSTRAINT `fk_entity_relation_review` FOREIGN KEY (`review_code`) REFERENCES `review_status` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `user_account` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '表内自增内部主键',
  `public_id` binary(16) NOT NULL COMMENT '应用生成的 UUIDv7 对外标识',
  `account_status` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'active' COMMENT '账号当前状态代码',
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '记录创建时间（UTC）',
  `updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) COMMENT '记录最后更新时间（UTC）',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_user_account_public_id` (`public_id`),
  CONSTRAINT `fk_user_account_status` FOREIGN KEY (`account_status`) REFERENCES `lifecycle_status` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

ALTER TABLE `audit_event`
  ADD CONSTRAINT `fk_audit_event_actor` FOREIGN KEY (`actor_user_id`) REFERENCES `user_account` (`id`);

CREATE TABLE `external_identity` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '表内自增内部主键',
  `user_id` bigint unsigned NOT NULL COMMENT '关联平台用户内部主键',
  `provider` varchar(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '第三方身份提供方机器标识',
  `subject` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL COMMENT '第三方身份提供方内的稳定用户标识',
  `email_normalized` varchar(320) CHARACTER SET ascii COLLATE ascii_general_ci NULL COMMENT '标准化后的邮箱地址',
  `verified_at` datetime(3) NULL COMMENT '第三方身份核验时间（UTC）',
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '记录创建时间（UTC）',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_external_identity_provider_subject` (`provider`,`subject`),
  KEY `idx_external_identity_user` (`user_id`),
  CONSTRAINT `fk_external_identity_user` FOREIGN KEY (`user_id`) REFERENCES `user_account` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `credential` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '表内自增内部主键',
  `user_id` bigint unsigned NOT NULL COMMENT '关联平台用户内部主键',
  `credential_type` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '登录凭据类型',
  `secret_hash` varchar(512) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '登录密钥的安全摘要',
  `algorithm` varchar(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '凭据摘要算法标识',
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '记录创建时间（UTC）',
  `revoked_at` datetime(3) NULL COMMENT '凭据或会话撤销时间（UTC）',
  PRIMARY KEY (`id`),
  KEY `idx_credential_user_active` (`user_id`,`revoked_at`),
  CONSTRAINT `fk_credential_user` FOREIGN KEY (`user_id`) REFERENCES `user_account` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `user_session` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '表内自增内部主键',
  `public_id` binary(16) NOT NULL COMMENT '应用生成的 UUIDv7 对外标识',
  `user_id` bigint unsigned NOT NULL COMMENT '关联平台用户内部主键',
  `refresh_token_hash` binary(32) NOT NULL COMMENT '刷新令牌的安全摘要',
  `device_label` varchar(255) NULL COMMENT '用户可识别的登录设备名称',
  `expires_at` datetime(3) NOT NULL COMMENT '记录失效时间（UTC）',
  `revoked_at` datetime(3) NULL COMMENT '凭据或会话撤销时间（UTC）',
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '记录创建时间（UTC）',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_user_session_public_id` (`public_id`),
  UNIQUE KEY `uk_user_session_refresh_hash` (`refresh_token_hash`),
  KEY `idx_user_session_user_expiry` (`user_id`,`expires_at`),
  CONSTRAINT `fk_user_session_user` FOREIGN KEY (`user_id`) REFERENCES `user_account` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `user_profile` (
  `user_id` bigint unsigned NOT NULL COMMENT '关联平台用户内部主键',
  `display_name` varchar(128) NULL COMMENT '用户展示名称',
  `avatar_asset_id` bigint unsigned NULL COMMENT '用户头像素材内部主键',
  `locale` varchar(16) CHARACTER SET ascii COLLATE ascii_general_ci NOT NULL DEFAULT 'zh-CN' COMMENT '用户界面语言与地区偏好',
  `preferences_json` json NULL COMMENT '用户私有偏好设置 JSON',
  PRIMARY KEY (`user_id`),
  CONSTRAINT `fk_user_profile_user` FOREIGN KEY (`user_id`) REFERENCES `user_account` (`id`),
  CONSTRAINT `fk_user_profile_avatar` FOREIGN KEY (`avatar_asset_id`) REFERENCES `asset` (`resource_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `creator_profile` (
  `user_id` bigint unsigned NOT NULL COMMENT '关联平台用户内部主键',
  `public_slug` varchar(96) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '创作者公开主页路径标识',
  `display_name` varchar(128) NOT NULL COMMENT '用户展示名称',
  `bio` text NULL COMMENT '创作者公开简介',
  `visibility_code` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'public' COMMENT '资源或记录可见范围代码',
  PRIMARY KEY (`user_id`),
  UNIQUE KEY `uk_creator_profile_slug` (`public_slug`),
  CONSTRAINT `fk_creator_profile_user` FOREIGN KEY (`user_id`) REFERENCES `user_account` (`id`),
  CONSTRAINT `fk_creator_profile_visibility` FOREIGN KEY (`visibility_code`) REFERENCES `visibility_scope` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `access_role` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '表内自增内部主键',
  `code` varchar(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '访问角色稳定机器代码',
  `name` varchar(128) NOT NULL COMMENT '业务对象名称',
  `is_system` tinyint(1) NOT NULL DEFAULT 0 COMMENT '角色是否为系统内置角色',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_access_role_code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `access_permission` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '表内自增内部主键',
  `code` varchar(96) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '访问权限稳定机器代码',
  `name` varchar(128) NOT NULL COMMENT '业务对象名称',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_access_permission_code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `role_permission` (
  `role_id` bigint unsigned NOT NULL COMMENT '关联访问角色内部主键',
  `permission_id` bigint unsigned NOT NULL COMMENT '关联访问权限内部主键',
  PRIMARY KEY (`role_id`,`permission_id`),
  CONSTRAINT `fk_role_permission_role` FOREIGN KEY (`role_id`) REFERENCES `access_role` (`id`),
  CONSTRAINT `fk_role_permission_permission` FOREIGN KEY (`permission_id`) REFERENCES `access_permission` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `user_role` (
  `user_id` bigint unsigned NOT NULL COMMENT '关联平台用户内部主键',
  `role_id` bigint unsigned NOT NULL COMMENT '关联访问角色内部主键',
  `granted_by_user_id` bigint unsigned NULL COMMENT '授予角色的操作者用户内部主键',
  `granted_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '角色授权时间（UTC）',
  `expires_at` datetime(3) NULL COMMENT '记录失效时间（UTC）',
  PRIMARY KEY (`user_id`,`role_id`),
  CONSTRAINT `fk_user_role_user` FOREIGN KEY (`user_id`) REFERENCES `user_account` (`id`),
  CONSTRAINT `fk_user_role_role` FOREIGN KEY (`role_id`) REFERENCES `access_role` (`id`),
  CONSTRAINT `fk_user_role_granted_by` FOREIGN KEY (`granted_by_user_id`) REFERENCES `user_account` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `user_consent` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '表内自增内部主键',
  `user_id` bigint unsigned NOT NULL COMMENT '关联平台用户内部主键',
  `consent_type` varchar(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '用户授权事项类型',
  `document_version` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '用户授权对应的协议版本',
  `granted` tinyint(1) NOT NULL COMMENT '用户是否同意授权事项',
  `recorded_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '用户授权记录时间（UTC）',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_user_consent_version` (`user_id`,`consent_type`,`document_version`),
  CONSTRAINT `fk_user_consent_user` FOREIGN KEY (`user_id`) REFERENCES `user_account` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `editorial_document` (
  `resource_id` bigint unsigned NOT NULL COMMENT '关联统一资源内部主键',
  `document_type` varchar(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '编辑文档类型',
  `slug` varchar(160) CHARACTER SET ascii COLLATE ascii_bin NULL COMMENT '文档稳定路径标识',
  `current_revision_id` bigint unsigned NULL COMMENT '当前生效修订内部主键',
  PRIMARY KEY (`resource_id`),
  UNIQUE KEY `uk_editorial_document_slug` (`slug`),
  CONSTRAINT `fk_editorial_document_resource` FOREIGN KEY (`resource_id`) REFERENCES `resource` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `document_revision` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '表内自增内部主键',
  `public_id` binary(16) NOT NULL COMMENT '应用生成的 UUIDv7 对外标识',
  `document_id` bigint unsigned NOT NULL COMMENT '所属编辑文档资源内部主键',
  `revision_number` int unsigned NOT NULL COMMENT '文档内单调递增的修订序号',
  `title` varchar(512) NOT NULL COMMENT '文档修订标题',
  `summary` text NULL COMMENT '文档修订摘要',
  `body_markdown` mediumtext NULL COMMENT '文档 Markdown 正文',
  `author_user_id` bigint unsigned NULL COMMENT '内容作者用户内部主键',
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '记录创建时间（UTC）',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_document_revision_public_id` (`public_id`),
  UNIQUE KEY `uk_document_revision_number` (`document_id`,`revision_number`),
  CONSTRAINT `fk_document_revision_document` FOREIGN KEY (`document_id`) REFERENCES `editorial_document` (`resource_id`),
  CONSTRAINT `fk_document_revision_author` FOREIGN KEY (`author_user_id`) REFERENCES `user_account` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

ALTER TABLE `editorial_document`
  ADD CONSTRAINT `fk_editorial_document_current_revision` FOREIGN KEY (`current_revision_id`) REFERENCES `document_revision` (`id`);

CREATE TABLE `revision_source` (
  `revision_id` bigint unsigned NOT NULL COMMENT '关联不可变修订内部主键',
  `source_id` bigint unsigned NOT NULL COMMENT '关联资料来源内部主键',
  `citation_note` varchar(1024) NULL COMMENT '修订引用来源的说明',
  PRIMARY KEY (`revision_id`,`source_id`),
  CONSTRAINT `fk_revision_source_revision` FOREIGN KEY (`revision_id`) REFERENCES `document_revision` (`id`),
  CONSTRAINT `fk_revision_source_source` FOREIGN KEY (`source_id`) REFERENCES `source` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `review_task` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '表内自增内部主键',
  `target_resource_id` bigint unsigned NOT NULL COMMENT '关系或操作指向的统一资源内部主键',
  `document_revision_id` bigint unsigned NULL COMMENT '关联文档修订内部主键',
  `review_dimension` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '审核任务关注的质量维度',
  `review_code` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '内容审核状态代码',
  `reviewer_user_id` bigint unsigned NULL COMMENT '执行审核的用户内部主键',
  `decision_note` text NULL COMMENT '映射或审核决定说明',
  `decided_at` datetime(3) NULL COMMENT '审核或权利决定时间（UTC）',
  PRIMARY KEY (`id`),
  KEY `idx_review_task_target` (`target_resource_id`,`review_dimension`,`review_code`),
  CONSTRAINT `fk_review_task_target` FOREIGN KEY (`target_resource_id`) REFERENCES `resource` (`id`),
  CONSTRAINT `fk_review_task_revision` FOREIGN KEY (`document_revision_id`) REFERENCES `document_revision` (`id`),
  CONSTRAINT `fk_review_task_status` FOREIGN KEY (`review_code`) REFERENCES `review_status` (`code`),
  CONSTRAINT `fk_review_task_reviewer` FOREIGN KEY (`reviewer_user_id`) REFERENCES `user_account` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `publication` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '表内自增内部主键',
  `public_id` binary(16) NOT NULL COMMENT '应用生成的 UUIDv7 对外标识',
  `target_resource_id` bigint unsigned NOT NULL COMMENT '关系或操作指向的统一资源内部主键',
  `document_revision_id` bigint unsigned NULL COMMENT '关联文档修订内部主键',
  `channel_code` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '内容交付渠道机器代码',
  `publication_code` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '发布流程状态代码',
  `visibility_code` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '资源或记录可见范围代码',
  `scheduled_at` datetime(3) NULL COMMENT '计划发布时间（UTC）',
  `published_at` datetime(3) NULL COMMENT '实际发布时间（UTC）',
  `withdrawn_at` datetime(3) NULL COMMENT '内容撤回时间（UTC）',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_publication_public_id` (`public_id`),
  KEY `idx_publication_channel_status` (`channel_code`,`publication_code`,`published_at`),
  CONSTRAINT `fk_publication_target` FOREIGN KEY (`target_resource_id`) REFERENCES `resource` (`id`),
  CONSTRAINT `fk_publication_revision` FOREIGN KEY (`document_revision_id`) REFERENCES `document_revision` (`id`),
  CONSTRAINT `fk_publication_channel` FOREIGN KEY (`channel_code`) REFERENCES `delivery_channel` (`code`),
  CONSTRAINT `fk_publication_status` FOREIGN KEY (`publication_code`) REFERENCES `publication_status` (`code`),
  CONSTRAINT `fk_publication_visibility` FOREIGN KEY (`visibility_code`) REFERENCES `visibility_scope` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `taxonomy_term` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '表内自增内部主键',
  `namespace` varchar(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '分类或标签命名空间',
  `code` varchar(96) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '分类词条稳定机器代码',
  `label` varchar(255) NOT NULL COMMENT '分类词条显示名称',
  `parent_term_id` bigint unsigned NULL COMMENT '上级分类词条内部主键',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_taxonomy_term` (`namespace`,`code`),
  CONSTRAINT `fk_taxonomy_term_parent` FOREIGN KEY (`parent_term_id`) REFERENCES `taxonomy_term` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `term_assignment` (
  `target_resource_id` bigint unsigned NOT NULL COMMENT '关系或操作指向的统一资源内部主键',
  `term_id` bigint unsigned NOT NULL COMMENT '关联分类词条内部主键',
  PRIMARY KEY (`target_resource_id`,`term_id`),
  CONSTRAINT `fk_term_assignment_target` FOREIGN KEY (`target_resource_id`) REFERENCES `resource` (`id`),
  CONSTRAINT `fk_term_assignment_term` FOREIGN KEY (`term_id`) REFERENCES `taxonomy_term` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `feature_placement` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '表内自增内部主键',
  `target_resource_id` bigint unsigned NOT NULL COMMENT '关系或操作指向的统一资源内部主键',
  `channel_code` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '内容交付渠道机器代码',
  `slot_code` varchar(96) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '渠道推荐位机器代码',
  `sort_order` int NOT NULL DEFAULT 0 COMMENT '同组记录的升序排列值',
  `starts_at` datetime(3) NULL COMMENT '业务有效期开始时间（UTC）',
  `ends_at` datetime(3) NULL COMMENT '业务有效期结束时间（UTC）',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_feature_placement` (`channel_code`,`slot_code`,`target_resource_id`),
  CONSTRAINT `fk_feature_placement_target` FOREIGN KEY (`target_resource_id`) REFERENCES `resource` (`id`),
  CONSTRAINT `fk_feature_placement_channel` FOREIGN KEY (`channel_code`) REFERENCES `delivery_channel` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `quiz_question` (
  `resource_id` bigint unsigned NOT NULL COMMENT '关联统一资源内部主键',
  `current_revision_id` bigint unsigned NULL COMMENT '当前生效修订内部主键',
  PRIMARY KEY (`resource_id`),
  CONSTRAINT `fk_quiz_question_resource` FOREIGN KEY (`resource_id`) REFERENCES `resource` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `quiz_revision` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '表内自增内部主键',
  `public_id` binary(16) NOT NULL COMMENT '应用生成的 UUIDv7 对外标识',
  `question_id` bigint unsigned NOT NULL COMMENT '所属知识题目资源内部主键',
  `revision_number` int unsigned NOT NULL COMMENT '文档内单调递增的修订序号',
  `question_text` text NOT NULL COMMENT '题目修订的题干正文',
  `explanation` text NULL COMMENT '题目答案解释',
  `answer_mode` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'single' COMMENT '题目答案选择模式',
  `author_user_id` bigint unsigned NULL COMMENT '内容作者用户内部主键',
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '记录创建时间（UTC）',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_quiz_revision_public_id` (`public_id`),
  UNIQUE KEY `uk_quiz_revision_number` (`question_id`,`revision_number`),
  CONSTRAINT `fk_quiz_revision_question` FOREIGN KEY (`question_id`) REFERENCES `quiz_question` (`resource_id`),
  CONSTRAINT `fk_quiz_revision_author` FOREIGN KEY (`author_user_id`) REFERENCES `user_account` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

ALTER TABLE `quiz_question`
  ADD CONSTRAINT `fk_quiz_question_current_revision` FOREIGN KEY (`current_revision_id`) REFERENCES `quiz_revision` (`id`);

CREATE TABLE `quiz_option` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '表内自增内部主键',
  `revision_id` bigint unsigned NOT NULL COMMENT '关联不可变修订内部主键',
  `option_key` varchar(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '题目选项稳定键',
  `option_text` text NOT NULL COMMENT '题目选项正文',
  `is_correct` tinyint(1) NOT NULL DEFAULT 0 COMMENT '选项是否为正确答案',
  `sort_order` int NOT NULL COMMENT '同组记录的升序排列值',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_quiz_option_key` (`revision_id`,`option_key`),
  UNIQUE KEY `uk_quiz_option_order` (`revision_id`,`sort_order`),
  CONSTRAINT `fk_quiz_option_revision` FOREIGN KEY (`revision_id`) REFERENCES `quiz_revision` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 表级中文注释是物理模型的一部分；新增表时必须在本段登记明确职责。
ALTER TABLE `lifecycle_status` COMMENT = '通用业务对象生命周期状态字典';
ALTER TABLE `review_status` COMMENT = '内容与资料审核状态字典';
ALTER TABLE `rights_status` COMMENT = '素材权利判定状态字典';
ALTER TABLE `visibility_scope` COMMENT = '资源与发布内容可见范围字典';
ALTER TABLE `publication_status` COMMENT = '内容发布流程状态字典';
ALTER TABLE `processing_status` COMMENT = '异步处理任务状态字典';
ALTER TABLE `staging_status` COMMENT = '暂存记录导入处理状态字典';
ALTER TABLE `issue_severity` COMMENT = '导入问题严重程度字典';
ALTER TABLE `resource_type` COMMENT = '平台统一资源类型字典';
ALTER TABLE `delivery_channel` COMMENT = '内容交付渠道及其能力配置';
ALTER TABLE `schema_migration` COMMENT = '数据库结构与数据迁移执行记录';
ALTER TABLE `dataset` COMMENT = '导入数据集的稳定身份与生命周期';
ALTER TABLE `dataset_snapshot` COMMENT = '数据集不可变版本及完整性摘要';
ALTER TABLE `snapshot_file` COMMENT = '数据集快照包含的文件清单与校验信息';
ALTER TABLE `import_batch` COMMENT = '数据快照的一次确定性导入执行记录';
ALTER TABLE `staging_record` COMMENT = '导入批次的原始及标准化暂存记录';
ALTER TABLE `resource` COMMENT = '跨领域业务对象的统一资源注册表';
ALTER TABLE `legacy_id_map` COMMENT = '外部或旧系统标识到 V2 资源的映射';
ALTER TABLE `import_issue` COMMENT = '导入过程中发现的异常与处理证据';
ALTER TABLE `audit_event` COMMENT = '高风险业务操作的不可变审计事件';
ALTER TABLE `source` COMMENT = '资料来源的稳定身份与基本元数据';
ALTER TABLE `source_snapshot` COMMENT = '来源页面或文档的不可变抓取快照';
ALTER TABLE `source_excerpt` COMMENT = '来源快照中受限保存的知识片段';
ALTER TABLE `citation` COMMENT = '平台资源对来源证据的引用关系';
ALTER TABLE `claim` COMMENT = '待核验或已核验的结构化事实主张';
ALTER TABLE `storage_provider` COMMENT = '文件存储位置提供方及配置键';
ALTER TABLE `storage_object` COMMENT = '按 SHA-256 去重的文件字节身份';
ALTER TABLE `storage_location` COMMENT = '文件对象在存储提供方中的相对位置';
ALTER TABLE `license_definition` COMMENT = '标准许可协议定义与引用地址';
ALTER TABLE `asset` COMMENT = '平台逻辑媒体素材及其基础属性';
ALTER TABLE `asset_file` COMMENT = '逻辑素材与源文件或主文件的关联';
ALTER TABLE `asset_source` COMMENT = '逻辑素材与资料来源的关联及排序';
ALTER TABLE `asset_usage_hint` COMMENT = '素材跨产品使用场景的内部建议';
ALTER TABLE `asset_tag` COMMENT = '素材导入阶段保留的内部标签';
ALTER TABLE `rendition_profile` COMMENT = '跨端媒体派生规格与转换参数';
ALTER TABLE `rendition` COMMENT = '素材按派生规格生成的媒体版本';
ALTER TABLE `media_binding` COMMENT = '业务资源与素材的语义化绑定关系';
ALTER TABLE `rights_statement` COMMENT = '来源中记录的素材权利声明';
ALTER TABLE `rights_decision` COMMENT = '平台对具体素材作出的权利使用决定';
ALTER TABLE `attribution_requirement` COMMENT = '素材使用时必须满足的署名要求';
ALTER TABLE `permission_grant` COMMENT = '权利方授予平台的单独使用许可';
ALTER TABLE `knowledge_entity` COMMENT = '文化知识实体的共同类型扩展根';
ALTER TABLE `entity_name` COMMENT = '文化实体的规范名、别名与多语言名称';
ALTER TABLE `entity_identifier` COMMENT = '文化实体在外部体系中的标识';
ALTER TABLE `place` COMMENT = '地域与文化地点类型扩展';
ALTER TABLE `tradition` COMMENT = '皮影地域流派与传统类型扩展';
ALTER TABLE `person` COMMENT = '传承人及文化人物类型扩展';
ALTER TABLE `person_role` COMMENT = '文化人物承担的身份与角色';
ALTER TABLE `organization` COMMENT = '收藏、研究、演出等机构类型扩展';
ALTER TABLE `play` COMMENT = '传统剧目稳定身份与基础信息';
ALTER TABLE `play_version` COMMENT = '剧目的文本、唱腔或演出版本';
ALTER TABLE `cultural_character` COMMENT = '传统剧目角色与文化人物形象';
ALTER TABLE `play_role` COMMENT = '剧目版本中的角色配置与关系';
ALTER TABLE `cultural_object` COMMENT = '皮影藏品及其他文化实物';
ALTER TABLE `object_identifier` COMMENT = '文化藏品登记号与馆藏编号';
ALTER TABLE `craft_process` COMMENT = '皮影制作工艺流程';
ALTER TABLE `craft_step` COMMENT = '制作工艺中的有序步骤';
ALTER TABLE `historical_event` COMMENT = '皮影发展历程中的历史节点';
ALTER TABLE `heritage_project` COMMENT = '非遗保护与现代传承项目';
ALTER TABLE `cultural_event` COMMENT = '展览、演出与教育等文化活动';
ALTER TABLE `entity_relation` COMMENT = '文化知识实体之间的有向关系';
ALTER TABLE `user_account` COMMENT = '平台统一用户账号与账号状态';
ALTER TABLE `external_identity` COMMENT = '用户在第三方身份提供方的账号绑定';
ALTER TABLE `credential` COMMENT = '用户登录凭据及其安全状态';
ALTER TABLE `user_session` COMMENT = '用户登录会话与撤销状态';
ALTER TABLE `user_profile` COMMENT = '用户私有资料与偏好设置';
ALTER TABLE `creator_profile` COMMENT = '用户对外展示的创作者资料';
ALTER TABLE `access_role` COMMENT = '平台访问控制角色定义';
ALTER TABLE `access_permission` COMMENT = '平台访问控制权限定义';
ALTER TABLE `role_permission` COMMENT = '访问角色与权限的授权关系';
ALTER TABLE `user_role` COMMENT = '用户获得的访问角色及有效期';
ALTER TABLE `user_consent` COMMENT = '用户对协议与数据用途的授权记录';
ALTER TABLE `editorial_document` COMMENT = '可编辑内容的稳定文档身份';
ALTER TABLE `document_revision` COMMENT = '编辑文档的不可变内容修订';
ALTER TABLE `revision_source` COMMENT = '文档修订所依据的来源证据';
ALTER TABLE `review_task` COMMENT = '内容修订的分维度审核任务';
ALTER TABLE `publication` COMMENT = '资源按渠道、版本和可见范围的发布记录';
ALTER TABLE `taxonomy_term` COMMENT = '命名空间内的层级分类词条';
ALTER TABLE `term_assignment` COMMENT = '平台资源与分类词条的关联';
ALTER TABLE `feature_placement` COMMENT = '各渠道推荐位中的资源编排';
ALTER TABLE `quiz_question` COMMENT = '知识题目的稳定资源身份';
ALTER TABLE `quiz_revision` COMMENT = '知识题目的不可变题干与答案修订';
ALTER TABLE `quiz_option` COMMENT = '题目修订包含的有序选项';
