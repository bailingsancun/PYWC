USE `cloud_shadow_v2`;

START TRANSACTION;

-- The recovery chapter previously had no visual binding. This contemporary
-- backstage photograph is a living-tradition reference, not event evidence.
INSERT INTO `media_binding` (`target_resource_id`,`asset_id`,`binding_role`,`caption`,`sort_order`)
SELECT history_identifier.entity_id, asset_map.target_resource_id, 'primary',
       '2009 年皮影后台操演影像，用作恢复与传承压力章节的活态旁证；并非 1966—1980 年代事件现场。', 0
FROM `entity_identifier` history_identifier
JOIN `legacy_id_map` asset_map
  ON asset_map.source_type='material.assets'
 AND asset_map.source_record_id='WM-97876696'
WHERE history_identifier.identifier_scheme='cloud-shadow-code'
  AND history_identifier.identifier_value='history-1966-recovery'
  AND NOT EXISTS (
    SELECT 1 FROM `media_binding` existing
    WHERE existing.target_resource_id=history_identifier.entity_id
      AND existing.binding_role='primary'
  );

INSERT INTO `schema_migration` (`version`,`description`)
SELECT '017','为历史时间轴恢复章节补充独立且明确标注性质的视觉旁证'
WHERE NOT EXISTS (SELECT 1 FROM `schema_migration` WHERE `version`='017');

COMMIT;
