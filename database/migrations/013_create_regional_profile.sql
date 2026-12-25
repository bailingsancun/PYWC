USE `cloud_shadow_v2`;

CREATE TABLE `regional_profile` (
  `tradition_id` bigint unsigned NOT NULL COMMENT '关联地方皮影传统资源内部主键',
  `legacy_profile_id` int unsigned NULL COMMENT '冻结旧库地域档案主键，仅用于迁移溯源',
  `map_region_name` varchar(128) NOT NULL COMMENT '与本地中国地图 GeoJSON 对应的省级名称',
  `school_code` varchar(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '七大影系或其他分布区机器代码',
  `school_name` varchar(128) NOT NULL COMMENT '影系中文显示名称',
  `popular_areas` varchar(1024) NULL COMMENT '主要流布地区',
  `styling_features` text NULL COMMENT '影偶造型特征',
  `coloring_features` text NULL COMMENT '设色与视觉特征',
  `singing_features` text NULL COMMENT '唱腔与音乐特征',
  `representative_plays` text NULL COMMENT '代表剧目',
  `heritage_level` varchar(128) NULL COMMENT '资料登记的保护或非遗层级',
  `source_note` varchar(512) NULL COMMENT '旧资料附带的来源说明',
  PRIMARY KEY (`tradition_id`),
  UNIQUE KEY `uk_regional_profile_legacy` (`legacy_profile_id`),
  UNIQUE KEY `uk_regional_profile_map_name` (`map_region_name`),
  KEY `idx_regional_profile_school` (`school_code`,`map_region_name`),
  CONSTRAINT `fk_regional_profile_tradition` FOREIGN KEY (`tradition_id`) REFERENCES `tradition` (`resource_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

ALTER TABLE `regional_profile` COMMENT = '地方皮影传统的地图选择与类型化观察资料';

INSERT INTO `schema_migration` (`version`,`description`)
VALUES ('013','建立地方皮影地图档案的类型化扩展表');
