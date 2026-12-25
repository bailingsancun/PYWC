USE `cloud_shadow_v2`;

START TRANSACTION;

-- Runtime storage is independent from both the frozen legacy backend and the
-- authoring catalogs. The sync script prepares these prefixes before this
-- migration is applied; originals remain untouched as provenance inputs.
INSERT INTO `storage_provider` (`code`,`provider_kind`,`root_config_key`,`lifecycle_code`)
SELECT 'project-asset-storage','filesystem','CLOUD_SHADOW_ASSET_STORAGE_ROOT','active'
WHERE NOT EXISTS (SELECT 1 FROM `storage_provider` WHERE `code`='project-asset-storage');

UPDATE `storage_provider`
SET `root_config_key`='CLOUD_SHADOW_ASSET_STORAGE_ROOT', `lifecycle_code`='active'
WHERE `code`='project-asset-storage';

CREATE TEMPORARY TABLE `_migration_011_location` (
  `storage_object_id` bigint unsigned NOT NULL,
  `storage_key` varchar(1024) NOT NULL,
  `visibility_code` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  KEY `idx_migration_011_location` (`storage_object_id`,`storage_key`(191))
) ENGINE=InnoDB;

INSERT INTO `_migration_011_location` (`storage_object_id`,`storage_key`,`visibility_code`)
SELECT sl.storage_object_id,
       CASE sp.code
         WHEN 'material-library' THEN CONCAT('library/',sl.storage_key)
         ELSE CONCAT('legacy-import/',sl.storage_key)
       END,
       sl.visibility_code
FROM `storage_location` sl
JOIN `storage_provider` sp ON sp.id=sl.provider_id
WHERE sp.code IN ('material-library','legacy-backend-resources')
  AND sl.lifecycle_code='active';

INSERT INTO `storage_location` (
  `storage_object_id`,`provider_id`,`storage_key`,`storage_key_sha256`,
  `visibility_code`,`lifecycle_code`,`is_primary`
)
SELECT candidate.storage_object_id, provider.id, candidate.storage_key,
       UNHEX(SHA2(candidate.storage_key,256)), candidate.visibility_code,'active',1
FROM `_migration_011_location` candidate
JOIN `storage_provider` provider ON provider.code='project-asset-storage'
WHERE NOT EXISTS (
  SELECT 1 FROM `storage_location` existing
  WHERE existing.provider_id=provider.id
    AND existing.storage_key_sha256=UNHEX(SHA2(candidate.storage_key,256))
);

UPDATE `storage_location` location
JOIN `storage_provider` provider ON provider.id=location.provider_id
SET location.is_primary=1, location.lifecycle_code='active'
WHERE provider.code='project-asset-storage';

UPDATE `storage_location` location
JOIN `storage_provider` provider ON provider.id=location.provider_id
SET location.is_primary=0, location.lifecycle_code='archived'
WHERE provider.code IN ('material-library','legacy-backend-resources');

UPDATE `storage_provider`
SET `lifecycle_code`='archived'
WHERE `code` IN ('material-library','legacy-backend-resources');

DROP TEMPORARY TABLE `_migration_011_location`;

-- Visibility is an editorial publication decision. It is deliberately not
-- derived from license_code or rights_decision. These imported source records
-- remain internal drafts because they have not completed editorial review,
-- while their independent rights metadata remains unknown/cleared as recorded.
CREATE TEMPORARY TABLE `_migration_011_region` (
  `place_code` varchar(96) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `place_name` varchar(128) NOT NULL,
  `tradition_code` varchar(96) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `tradition_name` varchar(128) NOT NULL,
  `summary` text NOT NULL,
  `material_asset_id` varchar(96) CHARACTER SET ascii COLLATE ascii_bin NULL,
  `legacy_asset_title` varchar(512) NULL,
  PRIMARY KEY (`tradition_code`),
  UNIQUE KEY `uk_migration_011_place` (`place_code`)
) ENGINE=InnoDB;

INSERT INTO `_migration_011_region` VALUES
  ('place-shaanxi','陕西','tradition-shaanxi','陕西皮影','秦晋影系的重要代表。现有资料记录陕西东路、西路影偶在轮廓、脸谱与雕刻程式上的差异，并列出老腔、弦板腔、碗碗腔等多种唱腔。','WM-42548670',NULL),
  ('place-hebei-tangshan','河北唐山','tradition-tangshan','唐山皮影','滦州影系的重要代表，集中分布于滦州、乐亭一带。资料记录其驴皮影偶、通天鼻造型，以及以乐亭方言为基础的掐嗓唱法。','WM-30259963',NULL),
  ('place-shanxi','山西','tradition-shanxi','山西皮影','分为晋南与晋中两路：南路形体小巧、刻工细密，北路形体略大；纸窗与纱窗影人在用色和雕镂上也各有差异。',NULL,'山西皮影选粹·一'),
  ('place-zhejiang-haining','浙江海宁','tradition-haining','浙江皮影','以杭州、海宁一带为主要观察范围。资料记录透明羊皮、重彩绘制、机关关节与多操纵杆结构，以及昆腔和江南丝竹对唱腔的影响。','WM-36069832',NULL),
  ('place-sichuan','四川','tradition-sichuan','四川皮影','成都灯影、川北皮影与纸灯影等形态并存，影偶造型吸收川剧、蜀锦、年画等地方艺术，唱腔也大量融入川剧音乐。','WM-51635231',NULL),
  ('place-gansu','甘肃','tradition-gansu','甘肃皮影','现有资料以陇东、环县皮影为主要线索，记录头大身小、外轮廓简练的影偶特征，以及以陇东方言、渔鼓和简板伴奏的道情唱法。',NULL,NULL),
  ('place-hubei','湖北','tradition-hubei','湖北皮影','资料将湖北皮影分为魏谱、门神谱与汉口皮影三类，分别分布于鄂北鄂西北、江汉平原及汉口周边，并形成不同尺寸、雕工与唱腔。',NULL,NULL),
  ('place-hunan','湖南','tradition-hunan','湖南皮影','长沙等地旧称影子戏或灯影戏。影偶造型趋向圆浑，近代出现纸壳阳刻、衬透明彩纸等工艺，唱腔吸收湘剧与花鼓戏。',NULL,'湖南省皮影图4'),
  ('place-yunnan','云南','tradition-yunnan','云南皮影','以易门、腾冲等地为主要线索。外来影戏与滇剧、花灯及地方小调结合，形成昆明小皮影、腾冲大皮影等地方形态。','WM-81411783',NULL),
  ('place-liaoning','辽宁','tradition-liaoning','辽宁皮影','凌源、岫岩、盖州等地方传统分布广泛。部分造型与唱腔受滦州影戏影响，另一些地区又融入东北大鼓、二人转和地方语调。',NULL,'辽宁省皮影图1'),
  ('place-qinghai','青海','tradition-qinghai','青海皮影','清代由陕西传入青海东部农业区，影人受陕西西路影响而形体稍大；音乐由唱腔、唢呐牌子和锣鼓击乐等部分组成。',NULL,'青海皮影选粹·一'),
  ('place-shandong','山东','tradition-shandong','山东皮影','现有资料记录临清、定陶、枣庄、济南、泰山等地传统。影人多以牛皮雕镂，造型古拙粗犷，唱腔吸收山东地方戏和民歌曲调。',NULL,'山东皮影选粹·一'),
  ('place-henan','河南','tradition-henan','河南皮影','主要分布在豫西灵宝、豫南桐柏与豫东罗山等地。各地在影偶关节、脸谱和唱腔上差异明显，包括道情、地方小调等形态。','WM-97890204',NULL),
  ('place-guangdong','广东','tradition-guangdong','广东皮影','现有资料以海陆丰、潮州一带为主要线索，记录羊皮、纸影与沙牛皮等材料变化，以及以福佬方言演唱的白字曲传统。',NULL,'广东省皮影图1');

INSERT INTO `resource` (`public_id`,`resource_type_code`,`review_code`,`visibility_code`)
SELECT UNHEX(SUBSTRING(SHA2(CONCAT('cloud-shadow:011:',region.place_code),256),1,32)),
       'place','draft','internal'
FROM `_migration_011_region` region
WHERE NOT EXISTS (
  SELECT 1 FROM `entity_identifier` identifier
  WHERE identifier.identifier_scheme='cloud-shadow-code'
    AND identifier.identifier_value=region.place_code
);

INSERT INTO `knowledge_entity` (`resource_id`,`canonical_name`,`language_code`,`summary`)
SELECT resource.id,region.place_name,'zh-Hans',
       CONCAT('与',region.tradition_name,'资料相连的主要地域。地域边界仅用于当前档案索引，不替代正式行政区划或流派传播研究。')
FROM `_migration_011_region` region
JOIN `resource` resource
  ON resource.public_id=UNHEX(SUBSTRING(SHA2(CONCAT('cloud-shadow:011:',region.place_code),256),1,32))
WHERE NOT EXISTS (SELECT 1 FROM `knowledge_entity` existing WHERE existing.resource_id=resource.id);

INSERT INTO `place` (`resource_id`,`place_kind`,`standard_code`)
SELECT resource.id,'region_label',region.place_code
FROM `_migration_011_region` region
JOIN `resource` resource
  ON resource.public_id=UNHEX(SUBSTRING(SHA2(CONCAT('cloud-shadow:011:',region.place_code),256),1,32))
WHERE NOT EXISTS (SELECT 1 FROM `place` existing WHERE existing.resource_id=resource.id);

INSERT INTO `entity_identifier` (`entity_id`,`identifier_scheme`,`identifier_value`)
SELECT resource.id,'cloud-shadow-code',region.place_code
FROM `_migration_011_region` region
JOIN `resource` resource
  ON resource.public_id=UNHEX(SUBSTRING(SHA2(CONCAT('cloud-shadow:011:',region.place_code),256),1,32))
WHERE NOT EXISTS (
  SELECT 1 FROM `entity_identifier` existing
  WHERE existing.entity_id=resource.id AND existing.identifier_scheme='cloud-shadow-code'
    AND existing.identifier_value=region.place_code
);

INSERT INTO `resource` (`public_id`,`resource_type_code`,`review_code`,`visibility_code`)
SELECT UNHEX(SUBSTRING(SHA2(CONCAT('cloud-shadow:011:',region.tradition_code),256),1,32)),
       'tradition','draft','internal'
FROM `_migration_011_region` region
WHERE NOT EXISTS (
  SELECT 1 FROM `entity_identifier` identifier
  WHERE identifier.identifier_scheme='cloud-shadow-code'
    AND identifier.identifier_value=region.tradition_code
);

INSERT INTO `knowledge_entity` (`resource_id`,`canonical_name`,`language_code`,`summary`)
SELECT resource.id,region.tradition_name,'zh-Hans',region.summary
FROM `_migration_011_region` region
JOIN `resource` resource
  ON resource.public_id=UNHEX(SUBSTRING(SHA2(CONCAT('cloud-shadow:011:',region.tradition_code),256),1,32))
WHERE NOT EXISTS (SELECT 1 FROM `knowledge_entity` existing WHERE existing.resource_id=resource.id);

INSERT INTO `entity_identifier` (`entity_id`,`identifier_scheme`,`identifier_value`)
SELECT resource.id,'cloud-shadow-code',region.tradition_code
FROM `_migration_011_region` region
JOIN `resource` resource
  ON resource.public_id=UNHEX(SUBSTRING(SHA2(CONCAT('cloud-shadow:011:',region.tradition_code),256),1,32))
WHERE NOT EXISTS (
  SELECT 1 FROM `entity_identifier` existing
  WHERE existing.entity_id=resource.id AND existing.identifier_scheme='cloud-shadow-code'
    AND existing.identifier_value=region.tradition_code
);

-- Existing 010 entities and newly inserted entities meet at the stable code.
UPDATE `knowledge_entity` entity
JOIN `entity_identifier` identifier ON identifier.entity_id=entity.resource_id
JOIN `_migration_011_region` region ON region.place_code=identifier.identifier_value
SET entity.canonical_name=region.place_name,
    entity.language_code='zh-Hans',
    entity.summary=CONCAT('与',region.tradition_name,'资料相连的主要地域。地域边界仅用于当前档案索引，不替代正式行政区划或流派传播研究。')
WHERE identifier.identifier_scheme='cloud-shadow-code';

UPDATE `place` place_record
JOIN `entity_identifier` identifier ON identifier.entity_id=place_record.resource_id
JOIN `_migration_011_region` region ON region.place_code=identifier.identifier_value
SET place_record.standard_code=region.place_code,
    place_record.place_kind='region_label'
WHERE identifier.identifier_scheme='cloud-shadow-code';

UPDATE `knowledge_entity` entity
JOIN `entity_identifier` identifier ON identifier.entity_id=entity.resource_id
JOIN `_migration_011_region` region ON region.tradition_code=identifier.identifier_value
SET entity.canonical_name=region.tradition_name,
    entity.language_code='zh-Hans',
    entity.summary=region.summary
WHERE identifier.identifier_scheme='cloud-shadow-code';

INSERT INTO `tradition` (`resource_id`,`tradition_code`,`primary_place_id`)
SELECT tradition_identifier.entity_id,region.tradition_code,place_identifier.entity_id
FROM `_migration_011_region` region
JOIN `entity_identifier` tradition_identifier
  ON tradition_identifier.identifier_scheme='cloud-shadow-code'
 AND tradition_identifier.identifier_value=region.tradition_code
JOIN `entity_identifier` place_identifier
  ON place_identifier.identifier_scheme='cloud-shadow-code'
 AND place_identifier.identifier_value=region.place_code
WHERE NOT EXISTS (
  SELECT 1 FROM `tradition` existing WHERE existing.resource_id=tradition_identifier.entity_id
);

UPDATE `tradition` tradition_record
JOIN `entity_identifier` tradition_identifier ON tradition_identifier.entity_id=tradition_record.resource_id
JOIN `_migration_011_region` region ON region.tradition_code=tradition_identifier.identifier_value
JOIN `entity_identifier` place_identifier
  ON place_identifier.identifier_scheme='cloud-shadow-code'
 AND place_identifier.identifier_value=region.place_code
SET tradition_record.tradition_code=region.tradition_code,
    tradition_record.primary_place_id=place_identifier.entity_id
WHERE tradition_identifier.identifier_scheme='cloud-shadow-code';

INSERT INTO `citation` (`target_resource_id`,`source_id`,`locator`)
SELECT identifier.entity_id,source.id,
       CONCAT('本地采集 JSON：地方特色 / ',region.tradition_name)
FROM `_migration_011_region` region
JOIN `source` source ON source.source_code='CS-001'
JOIN `entity_identifier` identifier
  ON identifier.identifier_scheme='cloud-shadow-code'
 AND identifier.identifier_value IN (region.place_code,region.tradition_code)
WHERE NOT EXISTS (
  SELECT 1 FROM `citation` existing
  WHERE existing.target_resource_id=identifier.entity_id AND existing.source_id=source.id
);

INSERT INTO `entity_relation` (`public_id`,`from_entity_id`,`relation_type`,`to_entity_id`,`source_id`,`review_code`)
SELECT UNHEX(SUBSTRING(SHA2(CONCAT('cloud-shadow:011:rooted-in:',region.tradition_code),256),1,32)),
       tradition_identifier.entity_id,'rooted_in',place_identifier.entity_id,source.id,'draft'
FROM `_migration_011_region` region
JOIN `source` source ON source.source_code='CS-001'
JOIN `entity_identifier` tradition_identifier
  ON tradition_identifier.identifier_scheme='cloud-shadow-code'
 AND tradition_identifier.identifier_value=region.tradition_code
JOIN `entity_identifier` place_identifier
  ON place_identifier.identifier_scheme='cloud-shadow-code'
 AND place_identifier.identifier_value=region.place_code
WHERE NOT EXISTS (
  SELECT 1 FROM `entity_relation` existing
  WHERE existing.from_entity_id=tradition_identifier.entity_id
    AND existing.relation_type='rooted_in'
    AND existing.to_entity_id=place_identifier.entity_id
);

-- Remove only the broad tag-based bindings created by 010.
DELETE binding FROM `media_binding` binding
JOIN `entity_identifier` identifier ON identifier.entity_id=binding.target_resource_id
WHERE identifier.identifier_scheme='cloud-shadow-code'
  AND binding.caption LIKE '按现有素材地域标签%';

CREATE TEMPORARY TABLE `_migration_011_region_asset` (
  `tradition_code` varchar(96) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `asset_id` bigint unsigned NOT NULL,
  PRIMARY KEY (`tradition_code`)
) ENGINE=InnoDB;

INSERT INTO `_migration_011_region_asset` (`tradition_code`,`asset_id`)
SELECT region.tradition_code,material_map.target_resource_id
FROM `_migration_011_region` region
JOIN `legacy_id_map` material_map
  ON material_map.source_type='material.assets'
 AND material_map.source_record_id=region.material_asset_id
WHERE region.material_asset_id IS NOT NULL;

INSERT IGNORE INTO `_migration_011_region_asset` (`tradition_code`,`asset_id`)
SELECT region.tradition_code,MIN(asset.resource_id)
FROM `_migration_011_region` region
JOIN `asset` asset ON asset.title=region.legacy_asset_title
WHERE region.legacy_asset_title IS NOT NULL
GROUP BY region.tradition_code;

INSERT INTO `media_binding` (`target_resource_id`,`asset_id`,`binding_role`,`caption`,`sort_order`)
SELECT identifier.entity_id,region_asset.asset_id,'primary',
       CONCAT(region.tradition_name,'代表影像；用于地域档案观察，不据此推断全部流派边界。'),0
FROM `_migration_011_region` region
JOIN `_migration_011_region_asset` region_asset ON region_asset.tradition_code=region.tradition_code
JOIN `entity_identifier` identifier
  ON identifier.identifier_scheme='cloud-shadow-code'
 AND identifier.identifier_value IN (region.place_code,region.tradition_code)
WHERE NOT EXISTS (
  SELECT 1 FROM `media_binding` existing
  WHERE existing.target_resource_id=identifier.entity_id
    AND existing.asset_id=region_asset.asset_id
    AND existing.binding_role='primary'
);

DROP TEMPORARY TABLE `_migration_011_region_asset`;

-- Craft imagery follows the actual seven-step sequence. These are existing
-- internal illustration assets; they are not presented as documentary photos.
DELETE binding FROM `media_binding` binding
JOIN `entity_identifier` identifier ON identifier.entity_id=binding.target_resource_id
WHERE identifier.identifier_scheme='cloud-shadow-code'
  AND identifier.identifier_value='craft-shadow-puppet';

CREATE TEMPORARY TABLE `_migration_011_craft_media` (
  `step_order` int NOT NULL,
  `step_name` varchar(64) NOT NULL,
  `asset_title` varchar(512) NOT NULL,
  PRIMARY KEY (`step_order`)
) ENGINE=InnoDB;

INSERT INTO `_migration_011_craft_media` VALUES
  (1,'制皮','v2工艺步骤1'),(2,'画稿','v2工艺步骤2'),(3,'过稿','v2工艺步骤3'),
  (4,'雕刻','v2工艺步骤4'),(5,'敷彩','v2工艺步骤5'),(6,'发汗','v2工艺步骤6'),
  (7,'缀结','v2工艺步骤7');

INSERT INTO `media_binding` (`target_resource_id`,`asset_id`,`binding_role`,`caption`,`sort_order`)
SELECT identifier.entity_id,MIN(asset.resource_id),'process-step',
       CONCAT('步骤 ',LPAD(media.step_order,2,'0'),' · ',media.step_name,'；内部工艺示意图，不作为历史实物照片。'),
       media.step_order-1
FROM `_migration_011_craft_media` media
JOIN `entity_identifier` identifier
  ON identifier.identifier_scheme='cloud-shadow-code'
 AND identifier.identifier_value='craft-shadow-puppet'
JOIN `asset` asset ON asset.title=media.asset_title
GROUP BY identifier.entity_id,media.step_order,media.step_name;

DROP TEMPORARY TABLE `_migration_011_craft_media`;

-- Each history node receives at most one distinct, explicitly scoped image.
-- No generic China-tagged fallback and no repeated asset are permitted.
DELETE binding FROM `media_binding` binding
JOIN `entity_identifier` identifier ON identifier.entity_id=binding.target_resource_id
WHERE identifier.identifier_scheme='cloud-shadow-code'
  AND identifier.identifier_value LIKE 'history-%';

CREATE TEMPORARY TABLE `_migration_011_history_media` (
  `entity_code` varchar(96) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `asset_title` varchar(512) NULL,
  `material_asset_id` varchar(96) CHARACTER SET ascii COLLATE ascii_bin NULL,
  `caption` varchar(1024) NOT NULL,
  PRIMARY KEY (`entity_code`)
) ENGINE=InnoDB;

INSERT INTO `_migration_011_history_media` VALUES
  ('history-origin-legends','先秦至汉代历史配图',NULL,'旧站按先秦至汉代整理的皮影意象图；仅辅助理解起源传说，不是历史现场证据。'),
  ('history-song','宋代历史配图',NULL,'旧站按宋代整理的皮影意象图；事件事实仍以档案来源与文献记录为准。'),
  ('history-jin-yuan','元代历史配图',NULL,'旧站按元代整理的皮影意象图；用于时代视觉区分，不替代墓葬图像或传播文献。'),
  ('history-ming','明代历史配图',NULL,'旧站按明代整理的皮影意象图；用于时代视觉区分，不视为明代实物照片。'),
  ('history-qing-republic','清代历史配图',NULL,'旧站按清代整理的皮影意象图；用于时代视觉区分，不视为事件现场。'),
  ('history-1949-revival','近现代历史配图',NULL,'旧站近现代皮影意象图；用于章节区分，不作为1949年具体事件的照片证据。'),
  ('history-unesco-2011',NULL,'WM-97876683','2009年皮影操演现场影像，作为活态传承的视觉旁证；并非2011年列名现场。');

INSERT INTO `media_binding` (`target_resource_id`,`asset_id`,`binding_role`,`caption`,`sort_order`)
SELECT identifier.entity_id,MIN(asset.resource_id),'primary',history.caption,0
FROM `_migration_011_history_media` history
JOIN `entity_identifier` identifier
  ON identifier.identifier_scheme='cloud-shadow-code'
 AND identifier.identifier_value=history.entity_code
JOIN `asset` asset ON asset.title=history.asset_title
WHERE history.asset_title IS NOT NULL
GROUP BY identifier.entity_id,history.caption;

INSERT INTO `media_binding` (`target_resource_id`,`asset_id`,`binding_role`,`caption`,`sort_order`)
SELECT identifier.entity_id,material_map.target_resource_id,'primary',history.caption,0
FROM `_migration_011_history_media` history
JOIN `entity_identifier` identifier
  ON identifier.identifier_scheme='cloud-shadow-code'
 AND identifier.identifier_value=history.entity_code
JOIN `legacy_id_map` material_map
  ON material_map.source_type='material.assets'
 AND material_map.source_record_id=history.material_asset_id
WHERE history.material_asset_id IS NOT NULL;

DROP TEMPORARY TABLE `_migration_011_history_media`;
DROP TEMPORARY TABLE `_migration_011_region`;

INSERT INTO `schema_migration` (`version`,`description`)
SELECT '011','建立项目级素材存储，补齐十四个地域流派并重建唯一语义媒体绑定'
WHERE NOT EXISTS (SELECT 1 FROM `schema_migration` WHERE `version`='011');

COMMIT;
