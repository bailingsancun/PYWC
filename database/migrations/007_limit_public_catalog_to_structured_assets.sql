USE `cloud_shadow_v2`;

START TRANSACTION;

CREATE TEMPORARY TABLE `_migration_007_unscoped_gallery_asset` (
  `asset_id` bigint unsigned NOT NULL,
  `object_resource_id` bigint unsigned NOT NULL,
  PRIMARY KEY (`asset_id`),
  UNIQUE KEY `uk_migration_007_object_resource` (`object_resource_id`)
) ENGINE=InnoDB;

-- Migration 006 projected every registered image, including legacy UI and map
-- files. Keep the public atlas scoped to the curated material.assets dataset.
INSERT INTO `_migration_007_unscoped_gallery_asset` (`asset_id`, `object_resource_id`)
SELECT
  asset_resource.id,
  object_resource.id
FROM `resource` object_resource
JOIN `media_binding` binding ON binding.target_resource_id = object_resource.id
JOIN `resource` asset_resource ON asset_resource.id = binding.asset_id
WHERE object_resource.public_id = UNHEX(CONCAT(
    '019fa9760000',
    '7',
    SUBSTRING(SHA2(CONCAT('gallery-object:', HEX(asset_resource.public_id)), 256), 1, 3),
    '8',
    SUBSTRING(SHA2(CONCAT('gallery-object:', HEX(asset_resource.public_id)), 256), 4, 15)
  ))
  AND NOT EXISTS (
    SELECT 1
    FROM `legacy_id_map` material_asset
    WHERE material_asset.target_resource_id = asset_resource.id
      AND material_asset.source_type = 'material.assets'
  );

UPDATE `publication` publication_record
JOIN `_migration_007_unscoped_gallery_asset` candidate
  ON candidate.object_resource_id = publication_record.target_resource_id
SET publication_record.withdrawn_at = CURRENT_TIMESTAMP(3)
WHERE publication_record.channel_code = 'web'
  AND publication_record.withdrawn_at IS NULL;

UPDATE `resource` object_resource
JOIN `_migration_007_unscoped_gallery_asset` candidate
  ON candidate.object_resource_id = object_resource.id
SET
  object_resource.lifecycle_code = 'archived',
  object_resource.visibility_code = 'internal';

UPDATE `resource` asset_resource
JOIN `_migration_007_unscoped_gallery_asset` candidate
  ON candidate.asset_id = asset_resource.id
SET asset_resource.visibility_code = 'internal';

UPDATE `storage_location` location
SET location.visibility_code = 'internal'
WHERE location.lifecycle_code = 'active'
  AND NOT EXISTS (
    SELECT 1
    FROM `asset_file` public_file
    JOIN `resource` public_asset
      ON public_asset.id = public_file.asset_id
     AND public_asset.lifecycle_code = 'active'
     AND public_asset.visibility_code = 'public'
    WHERE public_file.storage_object_id = location.storage_object_id
  )
  AND NOT EXISTS (
    SELECT 1
    FROM `rendition` public_rendition
    JOIN `resource` public_asset
      ON public_asset.id = public_rendition.asset_id
     AND public_asset.lifecycle_code = 'active'
     AND public_asset.visibility_code = 'public'
    WHERE public_rendition.storage_object_id = location.storage_object_id
      AND public_rendition.status_code = 'succeeded'
  );

INSERT INTO `schema_migration` (`version`, `description`)
SELECT '007', '将公开图鉴限定为结构化素材总账中的图片'
WHERE NOT EXISTS (
  SELECT 1 FROM `schema_migration` WHERE `version` = '007'
);

DROP TEMPORARY TABLE `_migration_007_unscoped_gallery_asset`;

COMMIT;
