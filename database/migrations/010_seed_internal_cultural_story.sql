USE `cloud_shadow_v2`;

START TRANSACTION;

CREATE TEMPORARY TABLE `_migration_010_entity` (
  `code` varchar(96) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `entity_type` varchar(48) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `name` varchar(512) NOT NULL,
  `summary` text NOT NULL,
  `place_name` varchar(512) NULL,
  `start_year` int NULL,
  `end_year` int NULL,
  `date_label` varchar(255) NULL,
  PRIMARY KEY (`code`)
) ENGINE=InnoDB;

INSERT INTO `_migration_010_entity` VALUES
  ('place-shaanxi','place','陕西','秦晋影系的重要区域；现有资料以陕西皮影的造型程式、东西路差异及多样唱腔为观察线索。',NULL,NULL,NULL,NULL),
  ('place-hebei-tangshan','place','河北唐山','滦州影系的重要区域，相关资料重点记录乐亭、滦州皮影的造型、材料和唱腔。',NULL,NULL,NULL,NULL),
  ('place-zhejiang-haining','place','浙江海宁','江南皮影的重要传承区域，现有资料记录其透明羊皮、重彩绘制与机关结构等特征。',NULL,NULL,NULL,NULL),
  ('place-sichuan','place','四川','成都灯影、川北皮影与纸灯影等形态交汇的区域，体现外来影戏与本地艺术的融合。',NULL,NULL,NULL,NULL),
  ('place-liaoning','place','辽宁','凌源、岫岩等多种地方皮影分布区域，部分形态与滦州影系存在传播联系。',NULL,NULL,NULL,NULL),
  ('tradition-shaanxi','tradition','陕西皮影','以秦晋影系为观察范围；影偶造型常见洗炼轮廓与程式化刻法，唱腔存在老腔、弦板腔、碗碗腔等差异。','陕西',NULL,NULL,NULL),
  ('tradition-tangshan','tradition','唐山皮影','滦州影系的代表之一，以乐亭方言唱腔、驴皮影偶及融合剪纸年画的造型特征见长。','河北唐山',NULL,NULL,NULL),
  ('tradition-haining','tradition','海宁皮影','在江南地方艺术与习俗中发展，影偶透明度、重彩绘制和多操纵杆结构具有辨识度。','浙江海宁',NULL,NULL,NULL),
  ('tradition-sichuan','tradition','四川皮影','包含成都灯影、川北皮影与纸灯影等形态，造型与唱腔吸收川剧及本地工艺元素。','四川',NULL,NULL,NULL),
  ('tradition-liaoning','tradition','辽宁皮影','包含凌源、岫岩、盖州等地方传统，唱腔与造型呈现滦州影戏及东北地方艺术的多重影响。','辽宁',NULL,NULL,NULL),
  ('craft-shadow-puppet','craft_process','皮影制作基本流程','按现有中国美术学院皮影数字博物馆本地资料整理，从制皮、画稿到缀结形成七个连续步骤。',NULL,NULL,NULL,NULL),
  ('history-origin-legends','historical_event','关于皮影起源的多种传说','宫廷起源、张良退敌、观音演经等说法属于流传叙事，当前资料不足以将其确认为历史事实。',NULL,NULL,NULL,'汉代及更早传说（待考）'),
  ('history-song','historical_event','宋代影戏进入明确记载','宋代城市演艺空间中已有影戏活动、艺人与相关行业记载，南宋临安成为重要中心。','浙江海宁',960,1279,'宋代'),
  ('history-jin-yuan','historical_event','金元遗迹与向西传播','金元墓葬壁画留下影戏相关图像线索；元代扩张也推动影戏向西传播。',NULL,1115,1368,'金元时期'),
  ('history-ming','historical_event','明代流派发展与区域传播','现有资料将明代视为多地流派逐步成熟、传播范围继续扩大的重要时期。',NULL,1368,1644,'明代'),
  ('history-qing-republic','historical_event','清代至民国的盛衰变化','清代影戏扩展至更多地区并出现宫影戏、王府戏班和影戏茶馆；民国时期从业者与演出逐渐减少。',NULL,1644,1949,'清代至民国'),
  ('history-1949-revival','historical_event','1949 年后的短期复兴','现有资料记录了扶植与整理带来的恢复，也保留 1955 年班社和从业人数为不完全统计。',NULL,1949,1965,'1949—1965'),
  ('history-1966-recovery','historical_event','停演、恢复与传承压力','1966 年后传统演出受到中断；1976 年后恢复，但至二十世纪八十年代末又面临市场与人才断代压力。',NULL,1966,1989,'1966—1980 年代末'),
  ('history-unesco-2011','historical_event','中国皮影戏列入人类非遗代表作名录','2011 年，中国皮影戏列入联合国教科文组织人类非物质文化遗产代表作名录。',NULL,2011,2011,'2011');

INSERT INTO `resource` (`public_id`,`resource_type_code`,`review_code`,`visibility_code`)
SELECT UNHEX(SUBSTRING(SHA2(CONCAT('cloud-shadow:010:', e.code),256),1,32)), e.entity_type, 'draft', 'internal'
FROM `_migration_010_entity` e
WHERE NOT EXISTS (
  SELECT 1 FROM `resource` r JOIN `knowledge_entity` k ON k.resource_id=r.id
  WHERE r.resource_type_code=e.entity_type AND k.canonical_name=e.name
);

INSERT INTO `knowledge_entity` (`resource_id`,`canonical_name`,`language_code`,`summary`)
SELECT r.id,e.name,'zh-Hans',e.summary
FROM `_migration_010_entity` e
JOIN `resource` r ON r.public_id=UNHEX(SUBSTRING(SHA2(CONCAT('cloud-shadow:010:', e.code),256),1,32))
WHERE NOT EXISTS (SELECT 1 FROM `knowledge_entity` k WHERE k.resource_id=r.id);

UPDATE `knowledge_entity` k
JOIN `resource` r ON r.id=k.resource_id
JOIN `_migration_010_entity` e ON e.entity_type=r.resource_type_code AND e.name=k.canonical_name
SET k.summary=e.summary;

INSERT INTO `place` (`resource_id`,`place_kind`,`standard_code`)
SELECT r.id,'region_label',e.code FROM `_migration_010_entity` e
JOIN `knowledge_entity` k ON k.canonical_name=e.name
JOIN `resource` r ON r.id=k.resource_id AND r.resource_type_code='place'
WHERE e.entity_type='place' AND NOT EXISTS (SELECT 1 FROM `place` p WHERE p.resource_id=r.id);

UPDATE `place` p JOIN `knowledge_entity` k ON k.resource_id=p.resource_id
JOIN `_migration_010_entity` e ON e.entity_type='place' AND e.name=k.canonical_name
SET p.standard_code=COALESCE(p.standard_code,e.code);

INSERT INTO `tradition` (`resource_id`,`tradition_code`,`primary_place_id`)
SELECT r.id,e.code,pr.id FROM `_migration_010_entity` e
JOIN `resource` r ON r.public_id=UNHEX(SUBSTRING(SHA2(CONCAT('cloud-shadow:010:',e.code),256),1,32))
JOIN `knowledge_entity` pk ON pk.canonical_name=e.place_name
JOIN `resource` pr ON pr.id=pk.resource_id AND pr.resource_type_code='place'
WHERE e.entity_type='tradition' AND NOT EXISTS (SELECT 1 FROM `tradition` t WHERE t.resource_id=r.id);

INSERT INTO `craft_process` (`resource_id`,`tradition_id`)
SELECT r.id,NULL FROM `_migration_010_entity` e
JOIN `resource` r ON r.public_id=UNHEX(SUBSTRING(SHA2(CONCAT('cloud-shadow:010:',e.code),256),1,32))
WHERE e.entity_type='craft_process' AND NOT EXISTS (SELECT 1 FROM `craft_process` c WHERE c.resource_id=r.id);

INSERT INTO `craft_step` (`process_id`,`step_order`,`name`,`description`)
SELECT r.id,s.step_order,s.name,s.description
FROM (SELECT 1 step_order,'制皮' name,'选取并浸泡毛皮，拉平后反复刮除毛与杂物，再按影偶不同部位对皮料软硬厚薄的需求选材。' description
      UNION ALL SELECT 2,'画稿','在纸上完成影偶设计样谱，为脸谱、服饰、道具和纹样建立可传承的图稿。'
      UNION ALL SELECT 3,'过稿','将处理平展的皮料覆于样谱之上，用钢针把图样描到皮面，也称落样。'
      UNION ALL SELECT 4,'雕刻','用刻刀、蜡板等工具进行阴刻与阳刻，并依形象需要处理不同刀口和纹样。'
      UNION ALL SELECT 5,'敷彩','将调制后的颜色以套染、晕染、勾绘等方式施于影偶，使色彩进入皮面。'
      UNION ALL SELECT 6,'发汗','通过适当加热使敷彩进一步进入皮内，同时挥发皮料保留的水分。'
      UNION ALL SELECT 7,'缀结','将头、胸、腰、手、腿等分件连接，并根据表演需要安装操纵杆。') s
JOIN `resource` r ON r.public_id=UNHEX(SUBSTRING(SHA2('cloud-shadow:010:craft-shadow-puppet',256),1,32))
WHERE NOT EXISTS (SELECT 1 FROM `craft_step` cs WHERE cs.process_id=r.id AND cs.step_order=s.step_order);

INSERT INTO `historical_event` (`resource_id`,`start_year`,`end_year`,`date_label`,`primary_place_id`)
SELECT r.id,e.start_year,e.end_year,e.date_label,pr.id
FROM `_migration_010_entity` e
JOIN `resource` r ON r.public_id=UNHEX(SUBSTRING(SHA2(CONCAT('cloud-shadow:010:',e.code),256),1,32))
LEFT JOIN `knowledge_entity` pk ON pk.canonical_name=e.place_name
LEFT JOIN `resource` pr ON pr.id=pk.resource_id AND pr.resource_type_code='place'
WHERE e.entity_type='historical_event' AND NOT EXISTS (SELECT 1 FROM `historical_event` h WHERE h.resource_id=r.id);

INSERT INTO `entity_identifier` (`entity_id`,`identifier_scheme`,`identifier_value`)
SELECT r.id,'cloud-shadow-code',e.code FROM `_migration_010_entity` e
JOIN `knowledge_entity` k ON k.canonical_name=e.name
JOIN `resource` r ON r.id=k.resource_id AND r.resource_type_code=e.entity_type
WHERE NOT EXISTS (SELECT 1 FROM `entity_identifier` i WHERE i.entity_id=r.id AND i.identifier_scheme='cloud-shadow-code');

INSERT INTO `citation` (`target_resource_id`,`source_id`,`locator`)
SELECT i.entity_id,s.id,CASE WHEN e.code='history-unesco-2011' THEN 'UNESCO Representative List entry' ELSE '本地采集 JSON：地方特色、皮影制作或起源发展' END
FROM `_migration_010_entity` e JOIN `entity_identifier` i ON i.identifier_scheme='cloud-shadow-code' AND i.identifier_value=e.code
JOIN `source` s ON s.source_code=CASE WHEN e.code='history-unesco-2011' THEN 'CS-007' ELSE 'CS-001' END
WHERE NOT EXISTS (SELECT 1 FROM `citation` c WHERE c.target_resource_id=i.entity_id AND c.source_id=s.id);

CREATE TEMPORARY TABLE `_migration_010_media` (`entity_code` varchar(96),`region_tag` varchar(255));
INSERT INTO `_migration_010_media` VALUES
 ('place-shaanxi','陕西'),('tradition-shaanxi','陕西'),('place-hebei-tangshan','河北'),('tradition-tangshan','河北'),
 ('place-zhejiang-haining','浙江海宁'),('tradition-haining','浙江海宁'),('place-sichuan','四川'),('tradition-sichuan','四川'),
 ('place-liaoning','中国'),('tradition-liaoning','中国'),('craft-shadow-puppet','中国'),('history-song','浙江海宁'),
 ('history-jin-yuan','河北'),('history-ming','陕西'),('history-qing-republic','四川'),('history-1949-revival','中国'),
 ('history-1966-recovery','中国'),('history-unesco-2011','中国');

INSERT INTO `media_binding` (`target_resource_id`,`asset_id`,`binding_role`,`caption`,`sort_order`)
SELECT i.entity_id,MIN(at.asset_id),'primary',CONCAT('按现有素材地域标签“',m.region_tag,'”关联的内部预览影像；具体地域归属待逐件复核。'),0
FROM `_migration_010_media` m JOIN `entity_identifier` i ON i.identifier_scheme='cloud-shadow-code' AND i.identifier_value=m.entity_code
JOIN `asset_tag` at ON at.namespace='region' AND at.tag_value=m.region_tag
WHERE NOT EXISTS (SELECT 1 FROM `media_binding` mb WHERE mb.target_resource_id=i.entity_id AND mb.binding_role='primary')
GROUP BY i.entity_id,m.region_tag;

INSERT INTO `entity_relation` (`public_id`,`from_entity_id`,`relation_type`,`to_entity_id`,`source_id`,`review_code`)
SELECT UNHEX(SUBSTRING(SHA2(CONCAT('cloud-shadow:010:relation:',ti.identifier_value),256),1,32)),ti.entity_id,'rooted_in',t.primary_place_id,s.id,'draft'
FROM `tradition` t JOIN `entity_identifier` ti ON ti.entity_id=t.resource_id AND ti.identifier_scheme='cloud-shadow-code'
JOIN `source` s ON s.source_code='CS-001'
WHERE NOT EXISTS (SELECT 1 FROM `entity_relation` er WHERE er.from_entity_id=ti.entity_id AND er.relation_type='rooted_in' AND er.to_entity_id=t.primary_place_id);

INSERT INTO `schema_migration` (`version`,`description`)
SELECT '010','建立 Internal Preview 地域流派、制作工艺与历史叙事数据基线'
WHERE NOT EXISTS (SELECT 1 FROM `schema_migration` WHERE version='010');

DROP TEMPORARY TABLE `_migration_010_media`;
DROP TEMPORARY TABLE `_migration_010_entity`;
COMMIT;
