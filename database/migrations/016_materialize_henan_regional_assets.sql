USE `cloud_shadow_v2`;

START TRANSACTION;

CREATE TEMPORARY TABLE `_migration_016_henan_asset` (
  `legacy_media_id` bigint unsigned NOT NULL,
  `storage_object_id` bigint unsigned NOT NULL,
  PRIMARY KEY (`legacy_media_id`),
  UNIQUE KEY `uk_migration_016_storage` (`storage_object_id`)
) ENGINE=InnoDB;

INSERT INTO `_migration_016_henan_asset` (`legacy_media_id`,`storage_object_id`)
SELECT media.id,location.storage_object_id
FROM `cloud_shadow_legacy`.`profile_media` profile_media
JOIN `cloud_shadow_legacy`.`media_assets` media ON media.id=profile_media.media_id
JOIN `storage_provider` provider ON provider.code='project-asset-storage'
JOIN `storage_location` location
  ON location.provider_id=provider.id
 AND location.lifecycle_code='active'
 AND location.storage_key=CONCAT('legacy-import/',REPLACE(media.url,'hnpy(','hnpy ('))
WHERE profile_media.profile_id=20;

CREATE TEMPORARY TABLE `_migration_016_guard` (`resolved_count` int unsigned NOT NULL) ENGINE=InnoDB;
INSERT INTO `_migration_016_guard` (`resolved_count`)
SELECT IF(COUNT(*)=6,6,NULL) FROM `_migration_016_henan_asset`;

INSERT INTO `resource` (`public_id`,`resource_type_code`,`review_code`,`visibility_code`)
SELECT UNHEX(CONCAT(
         '019fa9745000','7',SUBSTRING(SHA2(CONCAT('legacy-media:',candidate.legacy_media_id),256),1,3),
         '8',SUBSTRING(SHA2(CONCAT('legacy-media:',candidate.legacy_media_id),256),4,15)
       )),
       'asset','draft','internal'
FROM `_migration_016_henan_asset` candidate
WHERE NOT EXISTS (
  SELECT 1 FROM `legacy_id_map` existing
  WHERE existing.source_type='legacy.media_assets'
    AND existing.source_record_id=CAST(candidate.legacy_media_id AS CHAR)
);

INSERT INTO `asset` (`resource_id`,`asset_kind`,`title`,`license_code`,`alt_text_status`)
SELECT resource.id,COALESCE(NULLIF(media.media_type,''),'image'),media.title,NULL,'draft'
FROM `_migration_016_henan_asset` candidate
JOIN `cloud_shadow_legacy`.`media_assets` media ON media.id=candidate.legacy_media_id
JOIN `resource` resource ON resource.public_id=UNHEX(CONCAT(
  '019fa9745000','7',SUBSTRING(SHA2(CONCAT('legacy-media:',candidate.legacy_media_id),256),1,3),
  '8',SUBSTRING(SHA2(CONCAT('legacy-media:',candidate.legacy_media_id),256),4,15)
));

INSERT INTO `asset_file` (`asset_id`,`storage_object_id`,`file_role`)
SELECT resource.id,candidate.storage_object_id,'source'
FROM `_migration_016_henan_asset` candidate
JOIN `resource` resource ON resource.public_id=UNHEX(CONCAT(
  '019fa9745000','7',SUBSTRING(SHA2(CONCAT('legacy-media:',candidate.legacy_media_id),256),1,3),
  '8',SUBSTRING(SHA2(CONCAT('legacy-media:',candidate.legacy_media_id),256),4,15)
));

INSERT INTO `legacy_id_map` (
  `dataset_id`,`source_type`,`source_record_id`,`target_resource_id`,`decision_note`
)
SELECT dataset.id,'legacy.media_assets',CAST(candidate.legacy_media_id AS CHAR),resource.id,
       'Materialized from canonical storage after resolving known Henan filename spacing mismatch'
FROM `_migration_016_henan_asset` candidate
JOIN `dataset` dataset ON dataset.code='legacy-cloudshadow-sql'
JOIN `resource` resource ON resource.public_id=UNHEX(CONCAT(
  '019fa9745000','7',SUBSTRING(SHA2(CONCAT('legacy-media:',candidate.legacy_media_id),256),1,3),
  '8',SUBSTRING(SHA2(CONCAT('legacy-media:',candidate.legacy_media_id),256),4,15)
));

INSERT IGNORE INTO `asset_source` (`asset_id`,`source_id`,`source_role`)
SELECT asset_map.target_resource_id,source.id,'legacy'
FROM `legacy_id_map` asset_map
JOIN `source` source ON source.source_code='LEGACY-DB'
WHERE asset_map.source_type='legacy.media_assets'
  AND asset_map.source_record_id IN ('359','360','361','362','363','364');

INSERT INTO `rights_decision` (`asset_id`,`rights_code`,`decision_basis`,`decided_at`)
SELECT asset_map.target_resource_id,'unknown','Legacy media has no independently verified public license',
       '2026-07-28 16:00:00.000'
FROM `legacy_id_map` asset_map
LEFT JOIN `rights_decision` existing ON existing.asset_id=asset_map.target_resource_id
WHERE asset_map.source_type='legacy.media_assets'
  AND asset_map.source_record_id IN ('359','360','361','362','363','364')
  AND existing.id IS NULL;

INSERT INTO `media_binding` (`target_resource_id`,`asset_id`,`binding_role`,`caption`,`sort_order`)
SELECT regional_profile.tradition_id,asset_map.target_resource_id,
       CASE profile_media.usage_type WHEN 'cover' THEN 'primary' ELSE 'gallery' END,
       COALESCE(NULLIF(profile_media.caption,''),CONCAT(regional_profile.map_region_name,'皮影影像 ',profile_media.sort_order)),
       profile_media.sort_order-1
FROM `regional_profile` regional_profile
JOIN `cloud_shadow_legacy`.`profile_media` profile_media ON profile_media.profile_id=regional_profile.legacy_profile_id
JOIN `legacy_id_map` asset_map
  ON asset_map.source_type='legacy.media_assets'
 AND asset_map.source_record_id=CAST(profile_media.media_id AS CHAR)
WHERE regional_profile.legacy_profile_id=20;

DELETE FROM `_migration_016_guard`;
INSERT INTO `_migration_016_guard` (`resolved_count`)
SELECT IF(COUNT(*)=204,204,NULL)
FROM `media_binding` binding
JOIN `regional_profile` profile ON profile.tradition_id=binding.target_resource_id;

DROP TEMPORARY TABLE `_migration_016_guard`;
DROP TEMPORARY TABLE `_migration_016_henan_asset`;

INSERT INTO `schema_migration` (`version`,`description`)
VALUES ('016','物化河南六张遗漏素材并校验地域媒体总数');

COMMIT;
