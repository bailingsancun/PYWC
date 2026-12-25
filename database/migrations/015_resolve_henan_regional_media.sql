USE `cloud_shadow_v2`;

START TRANSACTION;

-- The six Henan rows in the frozen legacy database omit the space before the
-- image sequence, while the physical files and canonical storage keys include
-- it. Resolve only those known records through the canonical storage object.
INSERT INTO `legacy_id_map` (
  `dataset_id`,`source_type`,`source_record_id`,`target_resource_id`,`decision_note`
)
SELECT dataset.id,'legacy.media_assets',CAST(media.id AS CHAR),MIN(asset_file.asset_id),
       'Resolved known Henan map filename spacing mismatch through canonical storage key'
FROM `cloud_shadow_legacy`.`profile_media` profile_media
JOIN `cloud_shadow_legacy`.`media_assets` media ON media.id=profile_media.media_id
JOIN `storage_provider` provider ON provider.code='project-asset-storage'
JOIN `storage_location` location
  ON location.provider_id=provider.id
 AND location.lifecycle_code='active'
 AND location.storage_key=CONCAT(
   'legacy-import/',
   REPLACE(TRIM(LEADING '/' FROM REPLACE(media.url,'\\','/')),'hnpy(','hnpy (')
 )
JOIN `asset_file` asset_file ON asset_file.storage_object_id=location.storage_object_id
JOIN `dataset` dataset ON dataset.code='legacy-cloudshadow-sql'
LEFT JOIN `legacy_id_map` existing
  ON existing.dataset_id=dataset.id
 AND existing.source_type='legacy.media_assets'
 AND existing.source_record_id=CAST(media.id AS CHAR)
WHERE profile_media.profile_id=20 AND existing.id IS NULL
GROUP BY dataset.id,media.id;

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
WHERE regional_profile.legacy_profile_id=20
  AND NOT EXISTS (
    SELECT 1 FROM `media_binding` existing
    WHERE existing.target_resource_id=regional_profile.tradition_id
      AND existing.asset_id=asset_map.target_resource_id
      AND existing.sort_order=profile_media.sort_order-1
  );

INSERT INTO `schema_migration` (`version`,`description`)
VALUES ('015','修复河南地域档案六条旧文件名空格差异并补齐媒体绑定');

COMMIT;
