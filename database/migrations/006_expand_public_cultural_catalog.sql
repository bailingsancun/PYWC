USE `cloud_shadow_v2`;

START TRANSACTION;

CREATE TEMPORARY TABLE `_migration_006_gallery_asset` (
  `asset_id` bigint unsigned NOT NULL,
  `object_public_id` binary(16) NOT NULL,
  PRIMARY KEY (`asset_id`),
  UNIQUE KEY `uk_migration_006_object_public_id` (`object_public_id`)
) ENGINE=InnoDB;

-- The structured library contains many image Assets that were imported without
-- a corresponding cultural-object projection. Give each unbound image a stable
-- archive identity while preserving the original Asset and source metadata.
INSERT INTO `_migration_006_gallery_asset` (`asset_id`, `object_public_id`)
SELECT DISTINCT
  a.resource_id,
  UNHEX(CONCAT(
    '019fa9760000',
    '7',
    SUBSTRING(SHA2(CONCAT('gallery-object:', HEX(ar.public_id)), 256), 1, 3),
    '8',
    SUBSTRING(SHA2(CONCAT('gallery-object:', HEX(ar.public_id)), 256), 4, 15)
  ))
FROM `asset` a
JOIN `resource` ar ON ar.id = a.resource_id
WHERE ar.lifecycle_code = 'active'
  AND EXISTS (
    SELECT 1
    FROM `asset_file` af
    JOIN `storage_object` so ON so.id = af.storage_object_id
    WHERE af.asset_id = a.resource_id
      AND so.media_type LIKE 'image/%'
  )
  AND NOT EXISTS (
    SELECT 1
    FROM `media_binding` mb
    JOIN `cultural_object` co ON co.resource_id = mb.target_resource_id
    WHERE mb.asset_id = a.resource_id
  );

INSERT INTO `resource` (
  `public_id`,
  `resource_type_code`,
  `review_code`,
  `visibility_code`
)
SELECT
  candidate.object_public_id,
  'cultural_object',
  'in_review',
  'public'
FROM `_migration_006_gallery_asset` candidate
WHERE NOT EXISTS (
  SELECT 1 FROM `resource` existing WHERE existing.public_id = candidate.object_public_id
);

INSERT INTO `knowledge_entity` (
  `resource_id`,
  `canonical_name`,
  `language_code`
)
SELECT
  object_resource.id,
  COALESCE(NULLIF(TRIM(a.title), ''), CONCAT('影偶影像 ', HEX(asset_resource.public_id))),
  'und'
FROM `_migration_006_gallery_asset` candidate
JOIN `resource` object_resource ON object_resource.public_id = candidate.object_public_id
JOIN `asset` a ON a.resource_id = candidate.asset_id
JOIN `resource` asset_resource ON asset_resource.id = a.resource_id
WHERE NOT EXISTS (
  SELECT 1 FROM `knowledge_entity` existing WHERE existing.resource_id = object_resource.id
);

INSERT INTO `cultural_object` (
  `resource_id`,
  `culture_label`
)
SELECT
  object_resource.id,
  NULLIF(GROUP_CONCAT(DISTINCT region_tag.tag_value ORDER BY region_tag.tag_value SEPARATOR '、'), '')
FROM `_migration_006_gallery_asset` candidate
JOIN `resource` object_resource ON object_resource.public_id = candidate.object_public_id
LEFT JOIN `asset_tag` region_tag
  ON region_tag.asset_id = candidate.asset_id
 AND region_tag.namespace = 'region'
WHERE NOT EXISTS (
  SELECT 1 FROM `cultural_object` existing WHERE existing.resource_id = object_resource.id
)
GROUP BY object_resource.id;

INSERT INTO `object_identifier` (
  `object_id`,
  `identifier_scheme`,
  `identifier_value`,
  `issuing_organization_id`
)
SELECT
  object_resource.id,
  'material-asset-id',
  asset_map.source_record_id,
  NULL
FROM `_migration_006_gallery_asset` candidate
JOIN `resource` object_resource ON object_resource.public_id = candidate.object_public_id
JOIN `legacy_id_map` asset_map
  ON asset_map.target_resource_id = candidate.asset_id
 AND asset_map.source_type = 'material.assets'
WHERE NOT EXISTS (
  SELECT 1
  FROM `object_identifier` existing
  WHERE existing.object_id = object_resource.id
    AND existing.identifier_scheme = 'material-asset-id'
    AND existing.identifier_value = asset_map.source_record_id
);

INSERT INTO `media_binding` (
  `target_resource_id`,
  `asset_id`,
  `binding_role`,
  `sort_order`
)
SELECT
  object_resource.id,
  candidate.asset_id,
  'primary',
  0
FROM `_migration_006_gallery_asset` candidate
JOIN `resource` object_resource ON object_resource.public_id = candidate.object_public_id
WHERE NOT EXISTS (
  SELECT 1
  FROM `media_binding` existing
  WHERE existing.target_resource_id = object_resource.id
    AND existing.asset_id = candidate.asset_id
    AND existing.binding_role = 'primary'
    AND existing.sort_order = 0
);

INSERT INTO `citation` (
  `target_resource_id`,
  `source_id`,
  `locator`
)
SELECT DISTINCT
  object_resource.id,
  asset_source.source_id,
  COALESCE(asset_source.source_page_url, 'Structured material library asset')
FROM `_migration_006_gallery_asset` candidate
JOIN `resource` object_resource ON object_resource.public_id = candidate.object_public_id
JOIN `asset_source` asset_source ON asset_source.asset_id = candidate.asset_id
WHERE NOT EXISTS (
  SELECT 1
  FROM `citation` existing
  WHERE existing.target_resource_id = object_resource.id
    AND existing.source_id = asset_source.source_id
);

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
    '019fa9761000',
    '7',
    SUBSTRING(SHA2(CONCAT('gallery-publication:', HEX(candidate.object_public_id)), 256), 1, 3),
    '8',
    SUBSTRING(SHA2(CONCAT('gallery-publication:', HEX(candidate.object_public_id)), 256), 4, 15)
  )),
  object_resource.id,
  'web',
  'published',
  'public',
  CURRENT_TIMESTAMP(3)
FROM `_migration_006_gallery_asset` candidate
JOIN `resource` object_resource ON object_resource.public_id = candidate.object_public_id
WHERE NOT EXISTS (
  SELECT 1
  FROM `publication` existing
  WHERE existing.target_resource_id = object_resource.id
    AND existing.channel_code = 'web'
    AND existing.publication_code = 'published'
    AND existing.visibility_code = 'public'
    AND existing.withdrawn_at IS NULL
);

UPDATE `resource` asset_resource
JOIN `_migration_006_gallery_asset` candidate ON candidate.asset_id = asset_resource.id
SET asset_resource.visibility_code = 'public';

UPDATE `storage_location` location
JOIN `asset_file` file ON file.storage_object_id = location.storage_object_id
JOIN `_migration_006_gallery_asset` candidate ON candidate.asset_id = file.asset_id
SET location.visibility_code = 'public'
WHERE location.lifecycle_code = 'active';

UPDATE `storage_location` location
JOIN `rendition` rendition ON rendition.storage_object_id = location.storage_object_id
JOIN `_migration_006_gallery_asset` candidate ON candidate.asset_id = rendition.asset_id
SET location.visibility_code = 'public'
WHERE location.lifecycle_code = 'active'
  AND rendition.status_code = 'succeeded';

INSERT INTO `schema_migration` (`version`, `description`)
SELECT '006', '将全部已入库图片投影为公开文化图鉴档案'
WHERE NOT EXISTS (
  SELECT 1 FROM `schema_migration` WHERE `version` = '006'
);

DROP TEMPORARY TABLE `_migration_006_gallery_asset`;

COMMIT;
