USE `cloud_shadow_v2`;

START TRANSACTION;

CREATE TEMPORARY TABLE `_migration_014_region` (
  `legacy_profile_id` int unsigned NOT NULL,
  `place_code` varchar(96) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `tradition_code` varchar(96) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `map_region_name` varchar(128) NOT NULL,
  `school_code` varchar(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  PRIMARY KEY (`legacy_profile_id`),
  UNIQUE KEY `uk_migration_014_place` (`place_code`),
  UNIQUE KEY `uk_migration_014_tradition` (`tradition_code`)
) ENGINE=InnoDB;

INSERT INTO `_migration_014_region` VALUES
  (1,'place-shaanxi','tradition-shaanxi','陕西省','qinjin'),
  (2,'place-gansu','tradition-gansu','甘肃省','qinjin'),
  (3,'place-qinghai','tradition-qinghai','青海省','qinjin'),
  (4,'place-shanxi','tradition-shanxi','山西省','qinjin'),
  (5,'place-ningxia','tradition-ningxia','宁夏回族自治区','qinjin'),
  (6,'place-hebei','tradition-hebei','河北省','luanzhou'),
  (7,'place-beijing','tradition-beijing','北京市','luanzhou'),
  (8,'place-tianjin','tradition-tianjin','天津市','luanzhou'),
  (9,'place-liaoning','tradition-liaoning','辽宁省','luanzhou'),
  (10,'place-jilin','tradition-jilin','吉林省','luanzhou'),
  (11,'place-heilongjiang','tradition-heilongjiang','黑龙江省','luanzhou'),
  (12,'place-inner-mongolia','tradition-inner-mongolia','内蒙古自治区','luanzhou'),
  (13,'place-shandong','tradition-shandong','山东省','shandong'),
  (14,'place-zhejiang','tradition-zhejiang','浙江省','hangzhou'),
  (15,'place-shanghai','tradition-shanghai','上海市','hangzhou'),
  (16,'place-jiangsu','tradition-jiangsu','江苏省','hangzhou'),
  (17,'place-sichuan','tradition-sichuan','四川省','chuanedian'),
  (18,'place-hubei','tradition-hubei','湖北省','chuanedian'),
  (19,'place-yunnan','tradition-yunnan','云南省','chuanedian'),
  (20,'place-henan','tradition-henan','河南省','chuanedian'),
  (21,'place-chongqing','tradition-chongqing','重庆市','chuanedian'),
  (22,'place-guizhou','tradition-guizhou','贵州省','chuanedian'),
  (23,'place-hunan','tradition-hunan','湖南省','xianggan'),
  (24,'place-jiangxi','tradition-jiangxi','江西省','xianggan'),
  (25,'place-guangdong','tradition-guangdong','广东省','chaozhou'),
  (26,'place-fujian','tradition-fujian','福建省','chaozhou'),
  (27,'place-taiwan','tradition-taiwan','台湾省','chaozhou'),
  (28,'place-guangxi','tradition-guangxi','广西壮族自治区','chaozhou'),
  (29,'place-hainan','tradition-hainan','海南省','chaozhou'),
  (30,'place-hong-kong','tradition-hong-kong','香港特别行政区','chaozhou'),
  (31,'place-macau','tradition-macau','澳门特别行政区','chaozhou'),
  (32,'place-xinjiang','tradition-xinjiang','新疆维吾尔自治区','other'),
  (33,'place-xizang','tradition-xizang','西藏自治区','other'),
  (34,'place-anhui','tradition-anhui','安徽省','other');

-- Two early internal codes described a city or subregion. Preserve the UUIDs
-- while promoting them to the province-level records used by the map.
UPDATE `entity_identifier`
SET `identifier_value`='place-hebei'
WHERE `identifier_scheme`='cloud-shadow-code' AND `identifier_value`='place-hebei-tangshan';
UPDATE `entity_identifier`
SET `identifier_value`='tradition-hebei'
WHERE `identifier_scheme`='cloud-shadow-code' AND `identifier_value`='tradition-tangshan';
UPDATE `entity_identifier`
SET `identifier_value`='place-zhejiang'
WHERE `identifier_scheme`='cloud-shadow-code' AND `identifier_value`='place-zhejiang-haining';
UPDATE `entity_identifier`
SET `identifier_value`='tradition-zhejiang'
WHERE `identifier_scheme`='cloud-shadow-code' AND `identifier_value`='tradition-haining';
UPDATE `place` SET `standard_code`='place-hebei' WHERE `standard_code`='place-hebei-tangshan';
UPDATE `place` SET `standard_code`='place-zhejiang' WHERE `standard_code`='place-zhejiang-haining';
UPDATE `tradition` SET `tradition_code`='tradition-hebei' WHERE `tradition_code`='tradition-tangshan';
UPDATE `tradition` SET `tradition_code`='tradition-zhejiang' WHERE `tradition_code`='tradition-haining';

INSERT INTO `resource` (`public_id`,`resource_type_code`,`review_code`,`visibility_code`)
SELECT UNHEX(SUBSTRING(SHA2(CONCAT('cloud-shadow:014:',region.place_code),256),1,32)),
       'place','draft','internal'
FROM `_migration_014_region` region
WHERE NOT EXISTS (
  SELECT 1 FROM `entity_identifier` identifier
  WHERE identifier.identifier_scheme='cloud-shadow-code'
    AND identifier.identifier_value=region.place_code
);

INSERT INTO `knowledge_entity` (`resource_id`,`canonical_name`,`language_code`,`summary`)
SELECT resource.id,legacy_region.name,'zh-Hans',
       CONCAT('与',legacy_region.name,'地方皮影档案相连的省级地图索引。行政区划用于交互定位，不等同于流派传播边界。')
FROM `_migration_014_region` region
JOIN `cloud_shadow_legacy`.`shadow_region_profiles` profile ON profile.id=region.legacy_profile_id
JOIN `cloud_shadow_legacy`.`regions` legacy_region ON legacy_region.id=profile.region_id
JOIN `resource` resource ON resource.public_id=UNHEX(SUBSTRING(SHA2(CONCAT('cloud-shadow:014:',region.place_code),256),1,32))
WHERE NOT EXISTS (SELECT 1 FROM `knowledge_entity` existing WHERE existing.resource_id=resource.id);

INSERT INTO `place` (`resource_id`,`place_kind`,`standard_code`)
SELECT resource.id,'province',region.place_code
FROM `_migration_014_region` region
JOIN `resource` resource ON resource.public_id=UNHEX(SUBSTRING(SHA2(CONCAT('cloud-shadow:014:',region.place_code),256),1,32))
WHERE NOT EXISTS (SELECT 1 FROM `place` existing WHERE existing.resource_id=resource.id);

INSERT INTO `entity_identifier` (`entity_id`,`identifier_scheme`,`identifier_value`)
SELECT resource.id,'cloud-shadow-code',region.place_code
FROM `_migration_014_region` region
JOIN `resource` resource ON resource.public_id=UNHEX(SUBSTRING(SHA2(CONCAT('cloud-shadow:014:',region.place_code),256),1,32))
WHERE NOT EXISTS (
  SELECT 1 FROM `entity_identifier` existing
  WHERE existing.identifier_scheme='cloud-shadow-code' AND existing.identifier_value=region.place_code
);

INSERT INTO `resource` (`public_id`,`resource_type_code`,`review_code`,`visibility_code`)
SELECT UNHEX(SUBSTRING(SHA2(CONCAT('cloud-shadow:014:',region.tradition_code),256),1,32)),
       'tradition','draft','internal'
FROM `_migration_014_region` region
WHERE NOT EXISTS (
  SELECT 1 FROM `entity_identifier` identifier
  WHERE identifier.identifier_scheme='cloud-shadow-code'
    AND identifier.identifier_value=region.tradition_code
);

INSERT INTO `knowledge_entity` (`resource_id`,`canonical_name`,`language_code`,`summary`)
SELECT resource.id,CONCAT(legacy_region.name,'皮影'),'zh-Hans',
       COALESCE(NULLIF(profile.summary,''),NULLIF(profile.detail_content,''),
         CONCAT(legacy_region.name,'地方皮影资料，现按旧库地域档案的造型、设色、唱腔与剧目字段重新投影。'))
FROM `_migration_014_region` region
JOIN `cloud_shadow_legacy`.`shadow_region_profiles` profile ON profile.id=region.legacy_profile_id
JOIN `cloud_shadow_legacy`.`regions` legacy_region ON legacy_region.id=profile.region_id
JOIN `resource` resource ON resource.public_id=UNHEX(SUBSTRING(SHA2(CONCAT('cloud-shadow:014:',region.tradition_code),256),1,32))
WHERE NOT EXISTS (SELECT 1 FROM `knowledge_entity` existing WHERE existing.resource_id=resource.id);

INSERT INTO `entity_identifier` (`entity_id`,`identifier_scheme`,`identifier_value`)
SELECT resource.id,'cloud-shadow-code',region.tradition_code
FROM `_migration_014_region` region
JOIN `resource` resource ON resource.public_id=UNHEX(SUBSTRING(SHA2(CONCAT('cloud-shadow:014:',region.tradition_code),256),1,32))
WHERE NOT EXISTS (
  SELECT 1 FROM `entity_identifier` existing
  WHERE existing.identifier_scheme='cloud-shadow-code' AND existing.identifier_value=region.tradition_code
);

INSERT INTO `tradition` (`resource_id`,`tradition_code`,`primary_place_id`)
SELECT tradition_identifier.entity_id,region.tradition_code,place_identifier.entity_id
FROM `_migration_014_region` region
JOIN `entity_identifier` tradition_identifier
  ON tradition_identifier.identifier_scheme='cloud-shadow-code'
 AND tradition_identifier.identifier_value=region.tradition_code
JOIN `entity_identifier` place_identifier
  ON place_identifier.identifier_scheme='cloud-shadow-code'
 AND place_identifier.identifier_value=region.place_code
WHERE NOT EXISTS (SELECT 1 FROM `tradition` existing WHERE existing.resource_id=tradition_identifier.entity_id);

UPDATE `knowledge_entity` entity
JOIN `entity_identifier` identifier ON identifier.entity_id=entity.resource_id AND identifier.identifier_scheme='cloud-shadow-code'
JOIN `_migration_014_region` region ON region.tradition_code=identifier.identifier_value
JOIN `cloud_shadow_legacy`.`shadow_region_profiles` profile ON profile.id=region.legacy_profile_id
JOIN `cloud_shadow_legacy`.`regions` legacy_region ON legacy_region.id=profile.region_id
SET entity.canonical_name=CONCAT(legacy_region.name,'皮影'),
    entity.summary=COALESCE(NULLIF(profile.summary,''),NULLIF(profile.detail_content,''),
      CONCAT(legacy_region.name,'地方皮影资料，现按旧库地域档案的造型、设色、唱腔与剧目字段重新投影。'));

UPDATE `knowledge_entity` entity
JOIN `entity_identifier` identifier ON identifier.entity_id=entity.resource_id AND identifier.identifier_scheme='cloud-shadow-code'
JOIN `_migration_014_region` region ON region.place_code=identifier.identifier_value
JOIN `cloud_shadow_legacy`.`shadow_region_profiles` profile ON profile.id=region.legacy_profile_id
JOIN `cloud_shadow_legacy`.`regions` legacy_region ON legacy_region.id=profile.region_id
SET entity.canonical_name=legacy_region.name,
    entity.summary=CONCAT('与',legacy_region.name,'地方皮影档案相连的省级地图索引。行政区划用于交互定位，不等同于流派传播边界。');

UPDATE `place` place_record
JOIN `entity_identifier` identifier ON identifier.entity_id=place_record.resource_id AND identifier.identifier_scheme='cloud-shadow-code'
JOIN `_migration_014_region` region ON region.place_code=identifier.identifier_value
SET place_record.place_kind='province',place_record.standard_code=region.place_code;

UPDATE `tradition` tradition_record
JOIN `entity_identifier` identifier ON identifier.entity_id=tradition_record.resource_id AND identifier.identifier_scheme='cloud-shadow-code'
JOIN `_migration_014_region` region ON region.tradition_code=identifier.identifier_value
JOIN `entity_identifier` place_identifier
  ON place_identifier.identifier_scheme='cloud-shadow-code' AND place_identifier.identifier_value=region.place_code
SET tradition_record.tradition_code=region.tradition_code,tradition_record.primary_place_id=place_identifier.entity_id;

INSERT INTO `regional_profile` (
  `tradition_id`,`legacy_profile_id`,`map_region_name`,`school_code`,`school_name`,
  `popular_areas`,`styling_features`,`coloring_features`,`singing_features`,
  `representative_plays`,`heritage_level`,`source_note`
)
SELECT tradition_identifier.entity_id,profile.id,region.map_region_name,region.school_code,school.name,
       profile.popular_areas,profile.feature_styling,profile.feature_coloring,profile.feature_singing,
       profile.representative_plays,profile.heritage_level,profile.source_note
FROM `_migration_014_region` region
JOIN `cloud_shadow_legacy`.`shadow_region_profiles` profile ON profile.id=region.legacy_profile_id
JOIN `cloud_shadow_legacy`.`shadow_schools` school ON school.id=profile.school_id
JOIN `entity_identifier` tradition_identifier
  ON tradition_identifier.identifier_scheme='cloud-shadow-code'
 AND tradition_identifier.identifier_value=region.tradition_code
ON DUPLICATE KEY UPDATE
  `legacy_profile_id`=VALUES(`legacy_profile_id`),
  `map_region_name`=VALUES(`map_region_name`),
  `school_code`=VALUES(`school_code`),
  `school_name`=VALUES(`school_name`),
  `popular_areas`=VALUES(`popular_areas`),
  `styling_features`=VALUES(`styling_features`),
  `coloring_features`=VALUES(`coloring_features`),
  `singing_features`=VALUES(`singing_features`),
  `representative_plays`=VALUES(`representative_plays`),
  `heritage_level`=VALUES(`heritage_level`),
  `source_note`=VALUES(`source_note`);

DELETE binding
FROM `media_binding` binding
JOIN `regional_profile` profile ON profile.tradition_id=binding.target_resource_id;

INSERT INTO `media_binding` (`target_resource_id`,`asset_id`,`binding_role`,`caption`,`sort_order`)
SELECT regional_profile.tradition_id,asset_map.target_resource_id,
       CASE profile_media.usage_type WHEN 'cover' THEN 'primary' ELSE 'gallery' END,
       COALESCE(NULLIF(profile_media.caption,''),CONCAT(region.map_region_name,'皮影影像 ',profile_media.sort_order)),
       profile_media.sort_order-1
FROM `_migration_014_region` region
JOIN `regional_profile` regional_profile ON regional_profile.legacy_profile_id=region.legacy_profile_id
JOIN `cloud_shadow_legacy`.`profile_media` profile_media ON profile_media.profile_id=region.legacy_profile_id
JOIN `legacy_id_map` asset_map
  ON asset_map.source_type='legacy.media_assets'
 AND asset_map.source_record_id=CAST(profile_media.media_id AS CHAR)
ORDER BY region.legacy_profile_id,profile_media.sort_order,profile_media.id;

INSERT INTO `citation` (`target_resource_id`,`source_id`,`locator`)
SELECT regional_profile.tradition_id,source.id,
       CONCAT('旧库地域档案 #',regional_profile.legacy_profile_id,' / ',regional_profile.map_region_name)
FROM `regional_profile` regional_profile
JOIN `source` source ON source.source_code='LEGACY-DB'
WHERE NOT EXISTS (
  SELECT 1 FROM `citation` existing
  WHERE existing.target_resource_id=regional_profile.tradition_id AND existing.source_id=source.id
);

DROP TEMPORARY TABLE `_migration_014_region`;

INSERT INTO `schema_migration` (`version`,`description`)
VALUES ('014','投影旧库三十四个地域档案及每地域六张媒体');

COMMIT;
