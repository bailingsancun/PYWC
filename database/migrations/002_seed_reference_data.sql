USE `cloud_shadow_v2`;

INSERT INTO `lifecycle_status` (`code`,`label`) VALUES
  ('active','启用'),('archived','已归档'),('deleted','已删除');

INSERT INTO `review_status` (`code`,`label`) VALUES
  ('draft','草稿'),('in_review','审核中'),('changes_requested','待修改'),
  ('approved','已通过'),('rejected','已拒绝');

INSERT INTO `rights_status` (`code`,`label`) VALUES
  ('unknown','未知'),('internal_only','仅内部使用'),('cleared','已许可'),
  ('restricted','受限制'),('expired','已过期');

INSERT INTO `visibility_scope` (`code`,`label`) VALUES
  ('private','仅本人'),('internal','内部'),('unlisted','不公开列出'),('public','公开');

INSERT INTO `publication_status` (`code`,`label`) VALUES
  ('draft','草稿'),('scheduled','已排期'),('published','已发布'),
  ('withdrawn','已撤回'),('superseded','已替代');

INSERT INTO `processing_status` (`code`,`label`) VALUES
  ('pending','待处理'),('queued','排队中'),('running','处理中'),
  ('succeeded','已成功'),('failed','失败'),('cancelled','已取消');

INSERT INTO `staging_status` (`code`,`label`) VALUES
  ('archived','仅归档'),('parsed','已解析'),('candidate','候选'),
  ('mapped','已映射'),('rejected','已拒绝');

INSERT INTO `issue_severity` (`code`,`label`) VALUES
  ('info','提示'),('warning','警告'),('error','错误'),('blocker','阻断');

INSERT INTO `resource_type` (`code`,`label`) VALUES
  ('asset','素材'),('place','地域'),('tradition','流派'),('person','文化人物'),
  ('organization','机构'),('play','剧目'),('play_version','剧目版本'),
  ('cultural_character','传统角色'),('cultural_object','藏品或文化对象'),
  ('craft_process','制作工艺'),('historical_event','历史节点'),
  ('heritage_project','传承或保护项目'),('cultural_event','展览演出或教育活动'),
  ('editorial_document','编辑文档'),('quiz_question','题目');

INSERT INTO `delivery_channel` (`code`,`label`,`is_public`) VALUES
  ('admin','管理工作台',0),('web','主 Web',1),('uniapp','UniApp / 微信小程序',1),
  ('app','移动 App',1),('web_3d','Web3D 数字展馆',1),('web_game','WebGame',1);

INSERT INTO `rendition_profile` (`code`,`media_kind`,`constraints_json`) VALUES
  ('thumbnail-sm','image',JSON_OBJECT('maxWidth',320,'maxHeight',320,'fit','cover')),
  ('card-md','image',JSON_OBJECT('maxWidth',960,'maxHeight',960,'fit','cover')),
  ('detail-lg','image',JSON_OBJECT('maxWidth',1920,'maxHeight',1920,'fit','inside')),
  ('poster-16x9','image',JSON_OBJECT('aspectRatio','16:9','maxWidth',1920,'fit','cover')),
  ('texture-mobile','image',JSON_OBJECT('maxWidth',1024,'maxHeight',1024,'powerOfTwo',true)),
  ('texture-desktop','image',JSON_OBJECT('maxWidth',2048,'maxHeight',2048,'powerOfTwo',true)),
  ('video-mobile','video',JSON_OBJECT('maxWidth',1280,'videoCodec','h264','audioCodec','aac')),
  ('model-mobile','model',JSON_OBJECT('format','glb','lod','mobile'));

INSERT INTO `access_role` (`code`,`name`,`is_system`) VALUES
  ('user','普通用户',1),('editor','内容编辑',1),('reviewer','审核人员',1),('administrator','系统管理员',1);

INSERT INTO `access_permission` (`code`,`name`) VALUES
  ('content.read.internal','读取内部内容'),('content.edit','编辑内容'),
  ('content.review','审核内容'),('content.publish','发布内容'),
  ('asset.manage','管理素材'),('rights.review','审核权利'),
  ('user.manage','管理用户'),('audit.read','读取审计');

INSERT INTO `role_permission` (`role_id`,`permission_id`)
SELECT r.id, p.id
FROM `access_role` r
JOIN `access_permission` p
  ON (r.code = 'editor' AND p.code IN ('content.read.internal','content.edit','asset.manage'))
  OR (r.code = 'reviewer' AND p.code IN ('content.read.internal','content.review','rights.review','audit.read'))
  OR (r.code = 'administrator');

INSERT INTO `schema_migration` (`version`,`description`) VALUES
  ('001','创建 Cloud-Shadow 数据库 V2 稳定物理模型'),
  ('002','写入状态、渠道、派生 Profile 与权限引用数据');
