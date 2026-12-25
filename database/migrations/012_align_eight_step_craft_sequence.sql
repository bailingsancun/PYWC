USE `cloud_shadow_v2`;

START TRANSACTION;

-- The existing illustration sequence contains two distinct material stages:
-- selecting suitable hide and processing it. Preserve both instead of shifting
-- every later illustration one step ahead of its actual subject.
CREATE TEMPORARY TABLE `_migration_012_process` (
  `process_id` bigint unsigned NOT NULL,
  `requires_alignment` tinyint(1) NOT NULL,
  PRIMARY KEY (`process_id`)
) ENGINE=InnoDB;

INSERT INTO `_migration_012_process` (`process_id`,`requires_alignment`)
SELECT identifier.entity_id,
       NOT EXISTS (
         SELECT 1 FROM `craft_step` existing
         WHERE existing.process_id=identifier.entity_id AND existing.name='选皮'
       )
FROM `entity_identifier` identifier
WHERE identifier.identifier_scheme='cloud-shadow-code'
  AND identifier.identifier_value='craft-shadow-puppet';

UPDATE `craft_step` step
JOIN `_migration_012_process` process ON process.process_id=step.process_id
SET step.step_order=step.step_order+100
WHERE process.requires_alignment=1 AND step.step_order>=2;

UPDATE `craft_step` step
JOIN `_migration_012_process` process ON process.process_id=step.process_id
SET step.step_order=step.step_order-99
WHERE process.requires_alignment=1 AND step.step_order>=102;

UPDATE `craft_step` step
JOIN `_migration_012_process` process ON process.process_id=step.process_id
SET step.name='选皮',
    step.description='选择洁净、厚薄适宜且透光均匀的皮料，并按影偶不同部位对软硬与韧性的要求完成初步分选。'
WHERE step.step_order=1;

INSERT INTO `craft_step` (`process_id`,`step_order`,`name`,`description`)
SELECT process.process_id,2,'制皮',
       '将皮料浸泡、拉平并反复刮除毛与杂物，使其达到便于描样、雕刻和透光操演的平整状态。'
FROM `_migration_012_process` process
WHERE NOT EXISTS (
  SELECT 1 FROM `craft_step` existing
  WHERE existing.process_id=process.process_id AND existing.step_order=2
);

DELETE binding FROM `media_binding` binding
JOIN `_migration_012_process` process ON process.process_id=binding.target_resource_id;

CREATE TEMPORARY TABLE `_migration_012_craft_media` (
  `step_order` int NOT NULL,
  `step_name` varchar(64) NOT NULL,
  `asset_title` varchar(512) NOT NULL,
  PRIMARY KEY (`step_order`)
) ENGINE=InnoDB;

INSERT INTO `_migration_012_craft_media` VALUES
  (1,'选皮','v2工艺步骤1'),(2,'制皮','v2工艺步骤2'),
  (3,'画稿','v2工艺步骤3'),(4,'过稿','v2工艺步骤4'),
  (5,'雕刻','v2工艺步骤5'),(6,'敷彩','v2工艺步骤6'),
  (7,'发汗','v2工艺步骤7'),(8,'缀结','v2工艺步骤8');

INSERT INTO `media_binding` (`target_resource_id`,`asset_id`,`binding_role`,`caption`,`sort_order`)
SELECT process.process_id,MIN(asset.resource_id),'process-step',
       CONCAT('步骤 ',LPAD(media.step_order,2,'0'),' · ',media.step_name,'；内部工艺示意图，不作为历史实物照片。'),
       media.step_order-1
FROM `_migration_012_craft_media` media
CROSS JOIN `_migration_012_process` process
JOIN `asset` asset ON asset.title=media.asset_title
GROUP BY process.process_id,media.step_order,media.step_name;

DROP TEMPORARY TABLE `_migration_012_craft_media`;
DROP TEMPORARY TABLE `_migration_012_process`;

INSERT INTO `schema_migration` (`version`,`description`)
SELECT '012','将皮影制作校准为选皮至缀结的八步流程并重建逐步媒体绑定'
WHERE NOT EXISTS (SELECT 1 FROM `schema_migration` WHERE `version`='012');

COMMIT;
