USE `cloud_shadow_v2`;

START TRANSACTION;

-- The cultural catalogue is a public reading experience. Authentication is
-- reserved for account and creation workflows, not for browsing the archive.
UPDATE `resource`
SET `visibility_code` = 'public'
WHERE `resource_type_code` = 'cultural_object'
  AND `lifecycle_code` = 'active';

INSERT INTO `publication` (
  `public_id`,
  `target_resource_id`,
  `channel_code`,
  `publication_code`,
  `visibility_code`,
  `published_at`
)
SELECT
  UNHEX(CONCAT(
    '019fa9750000',
    '7',
    SUBSTRING(SHA2(CONCAT('web-catalog:', HEX(r.public_id)), 256), 1, 3),
    '8',
    SUBSTRING(SHA2(CONCAT('web-catalog:', HEX(r.public_id)), 256), 4, 15)
  )),
  r.id,
  'web',
  'published',
  'public',
  CURRENT_TIMESTAMP(3)
FROM `resource` r
WHERE r.resource_type_code = 'cultural_object'
  AND r.lifecycle_code = 'active'
  AND NOT EXISTS (
    SELECT 1
    FROM `publication` p
    WHERE p.target_resource_id = r.id
      AND p.channel_code = 'web'
      AND p.publication_code = 'published'
      AND p.visibility_code = 'public'
      AND p.withdrawn_at IS NULL
  );

UPDATE `resource` asset_resource
JOIN `media_binding` binding ON binding.asset_id = asset_resource.id
JOIN `resource` target_resource ON target_resource.id = binding.target_resource_id
SET asset_resource.visibility_code = 'public'
WHERE target_resource.resource_type_code = 'cultural_object'
  AND target_resource.lifecycle_code = 'active'
  AND asset_resource.resource_type_code = 'asset'
  AND asset_resource.lifecycle_code = 'active';

UPDATE `storage_location` location
JOIN `asset_file` file ON file.storage_object_id = location.storage_object_id
JOIN `media_binding` binding ON binding.asset_id = file.asset_id
JOIN `resource` target_resource ON target_resource.id = binding.target_resource_id
SET location.visibility_code = 'public'
WHERE target_resource.resource_type_code = 'cultural_object'
  AND target_resource.lifecycle_code = 'active'
  AND location.lifecycle_code = 'active';

UPDATE `storage_location` location
JOIN `rendition` rendition ON rendition.storage_object_id = location.storage_object_id
JOIN `media_binding` binding ON binding.asset_id = rendition.asset_id
JOIN `resource` target_resource ON target_resource.id = binding.target_resource_id
SET location.visibility_code = 'public'
WHERE target_resource.resource_type_code = 'cultural_object'
  AND target_resource.lifecycle_code = 'active'
  AND rendition.status_code = 'succeeded'
  AND location.lifecycle_code = 'active';

INSERT INTO `schema_migration` (`version`, `description`)
SELECT '005', '公开 Web 首批文化图鉴及其媒体交付'
WHERE NOT EXISTS (
  SELECT 1 FROM `schema_migration` WHERE `version` = '005'
);

COMMIT;
