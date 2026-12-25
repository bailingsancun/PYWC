SELECT 'server_version' AS metric, VERSION() AS value
UNION ALL SELECT 'legacy_table_count', CAST((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='cloud_shadow_legacy' AND table_type='BASE TABLE') AS CHAR)
UNION ALL SELECT 'legacy_row_count', CAST((
  (SELECT COUNT(*) FROM cloud_shadow_legacy.admin_operation_logs) +
  (SELECT COUNT(*) FROM cloud_shadow_legacy.ai_generation_records) +
  (SELECT COUNT(*) FROM cloud_shadow_legacy.app_common_image) +
  (SELECT COUNT(*) FROM cloud_shadow_legacy.comments) +
  (SELECT COUNT(*) FROM cloud_shadow_legacy.content_items) +
  (SELECT COUNT(*) FROM cloud_shadow_legacy.content_media) +
  (SELECT COUNT(*) FROM cloud_shadow_legacy.content_tags) +
  (SELECT COUNT(*) FROM cloud_shadow_legacy.daily_appreciation) +
  (SELECT COUNT(*) FROM cloud_shadow_legacy.exhibition_items) +
  (SELECT COUNT(*) FROM cloud_shadow_legacy.exhibitions) +
  (SELECT COUNT(*) FROM cloud_shadow_legacy.gallery_zone_items) +
  (SELECT COUNT(*) FROM cloud_shadow_legacy.gallery_zones) +
  (SELECT COUNT(*) FROM cloud_shadow_legacy.inheritors) +
  (SELECT COUNT(*) FROM cloud_shadow_legacy.interactive_characters) +
  (SELECT COUNT(*) FROM cloud_shadow_legacy.media_assets) +
  (SELECT COUNT(*) FROM cloud_shadow_legacy.plays) +
  (SELECT COUNT(*) FROM cloud_shadow_legacy.profile_media) +
  (SELECT COUNT(*) FROM cloud_shadow_legacy.quiz_questions) +
  (SELECT COUNT(*) FROM cloud_shadow_legacy.regions) +
  (SELECT COUNT(*) FROM cloud_shadow_legacy.shadow_craft_process) +
  (SELECT COUNT(*) FROM cloud_shadow_legacy.shadow_history_timeline) +
  (SELECT COUNT(*) FROM cloud_shadow_legacy.shadow_region_profiles) +
  (SELECT COUNT(*) FROM cloud_shadow_legacy.shadow_schools) +
  (SELECT COUNT(*) FROM cloud_shadow_legacy.tags) +
  (SELECT COUNT(*) FROM cloud_shadow_legacy.user_favorites) +
  (SELECT COUNT(*) FROM cloud_shadow_legacy.users)
) AS CHAR)
UNION ALL SELECT 'legacy_staging_count', CAST((SELECT COUNT(*) FROM cloud_shadow_v2.staging_record sr JOIN cloud_shadow_v2.import_batch ib ON ib.id=sr.batch_id JOIN cloud_shadow_v2.dataset_snapshot ds ON ds.id=ib.snapshot_id JOIN cloud_shadow_v2.dataset d ON d.id=ds.dataset_id WHERE d.code='legacy-cloudshadow-sql') AS CHAR)
UNION ALL SELECT 'material_staging_count', CAST((SELECT COUNT(*) FROM cloud_shadow_v2.staging_record sr JOIN cloud_shadow_v2.import_batch ib ON ib.id=sr.batch_id JOIN cloud_shadow_v2.dataset_snapshot ds ON ds.id=ib.snapshot_id JOIN cloud_shadow_v2.dataset d ON d.id=ds.dataset_id WHERE d.code='material-library-v2') AS CHAR)
UNION ALL SELECT 'source_count', CAST((SELECT COUNT(*) FROM cloud_shadow_v2.source) AS CHAR)
UNION ALL SELECT 'material_asset_map_count', CAST((SELECT COUNT(*) FROM cloud_shadow_v2.legacy_id_map WHERE source_type='material.assets') AS CHAR)
UNION ALL SELECT 'material_location_count', CAST((SELECT COUNT(*) FROM cloud_shadow_v2.storage_location sl JOIN cloud_shadow_v2.storage_provider sp ON sp.id=sl.provider_id WHERE sp.code='material-library') AS CHAR)
UNION ALL SELECT 'legacy_location_count', CAST((SELECT COUNT(*) FROM cloud_shadow_v2.storage_location sl JOIN cloud_shadow_v2.storage_provider sp ON sp.id=sl.provider_id WHERE sp.code='legacy-backend-resources') AS CHAR)
UNION ALL SELECT 'canonical_location_count', CAST((SELECT COUNT(*) FROM cloud_shadow_v2.storage_location sl JOIN cloud_shadow_v2.storage_provider sp ON sp.id=sl.provider_id WHERE sp.code='project-asset-storage') AS CHAR)
UNION ALL SELECT 'active_storage_location_count', CAST((SELECT COUNT(*) FROM cloud_shadow_v2.storage_location WHERE lifecycle_code='active') AS CHAR)
UNION ALL SELECT 'archived_storage_location_count', CAST((SELECT COUNT(*) FROM cloud_shadow_v2.storage_location WHERE lifecycle_code='archived') AS CHAR)
UNION ALL SELECT 'storage_location_count', CAST((SELECT COUNT(*) FROM cloud_shadow_v2.storage_location) AS CHAR)
UNION ALL SELECT 'storage_object_count', CAST((SELECT COUNT(*) FROM cloud_shadow_v2.storage_object) AS CHAR)
UNION ALL SELECT 'collection_map_count', CAST((SELECT COUNT(*) FROM cloud_shadow_v2.legacy_id_map WHERE source_type='material.collections') AS CHAR)
UNION ALL SELECT 'play_map_count', CAST((SELECT COUNT(*) FROM cloud_shadow_v2.legacy_id_map WHERE source_type='material.plays') AS CHAR)
UNION ALL SELECT 'people_map_count', CAST((SELECT COUNT(*) FROM cloud_shadow_v2.legacy_id_map WHERE source_type='material.people') AS CHAR)
UNION ALL SELECT 'organization_map_count', CAST((SELECT COUNT(*) FROM cloud_shadow_v2.legacy_id_map WHERE source_type='material.organizations') AS CHAR)
UNION ALL SELECT 'project_map_count', CAST((SELECT COUNT(*) FROM cloud_shadow_v2.legacy_id_map WHERE source_type='material.heritage_projects') AS CHAR)
UNION ALL SELECT 'event_map_count', CAST((SELECT COUNT(*) FROM cloud_shadow_v2.legacy_id_map WHERE source_type='material.events') AS CHAR)
UNION ALL SELECT 'source_snapshot_count', CAST((SELECT COUNT(*) FROM cloud_shadow_v2.source_snapshot) AS CHAR)
UNION ALL SELECT 'source_excerpt_count', CAST((SELECT COUNT(*) FROM cloud_shadow_v2.source_excerpt) AS CHAR)
UNION ALL SELECT 'entity_relation_count', CAST((SELECT COUNT(*) FROM cloud_shadow_v2.entity_relation) AS CHAR)
UNION ALL SELECT 'tradition_count', CAST((SELECT COUNT(*) FROM cloud_shadow_v2.tradition) AS CHAR)
UNION ALL SELECT 'craft_step_count', CAST((SELECT COUNT(*) FROM cloud_shadow_v2.craft_step) AS CHAR)
UNION ALL SELECT 'craft_media_count', CAST((SELECT COUNT(*) FROM cloud_shadow_v2.media_binding mb JOIN cloud_shadow_v2.entity_identifier ei ON ei.entity_id=mb.target_resource_id WHERE ei.identifier_scheme='cloud-shadow-code' AND ei.identifier_value='craft-shadow-puppet') AS CHAR)
UNION ALL SELECT 'craft_unique_media_count', CAST((SELECT COUNT(DISTINCT mb.asset_id) FROM cloud_shadow_v2.media_binding mb JOIN cloud_shadow_v2.entity_identifier ei ON ei.entity_id=mb.target_resource_id WHERE ei.identifier_scheme='cloud-shadow-code' AND ei.identifier_value='craft-shadow-puppet') AS CHAR)
UNION ALL SELECT 'history_media_count', CAST((SELECT COUNT(*) FROM cloud_shadow_v2.media_binding mb JOIN cloud_shadow_v2.entity_identifier ei ON ei.entity_id=mb.target_resource_id WHERE ei.identifier_scheme='cloud-shadow-code' AND ei.identifier_value LIKE 'history-%') AS CHAR)
UNION ALL SELECT 'history_unique_media_count', CAST((SELECT COUNT(DISTINCT mb.asset_id) FROM cloud_shadow_v2.media_binding mb JOIN cloud_shadow_v2.entity_identifier ei ON ei.entity_id=mb.target_resource_id WHERE ei.identifier_scheme='cloud-shadow-code' AND ei.identifier_value LIKE 'history-%') AS CHAR)
UNION ALL SELECT 'internal_material_rights_count', CAST((SELECT COUNT(*) FROM cloud_shadow_v2.rights_decision rd JOIN cloud_shadow_v2.legacy_id_map lm ON lm.target_resource_id=rd.asset_id AND lm.source_type='material.assets' WHERE rd.rights_code='internal_only') AS CHAR)
UNION ALL SELECT 'legacy_mapped_without_rights_count', CAST((SELECT COUNT(*) FROM (SELECT DISTINCT lm.target_resource_id FROM cloud_shadow_v2.legacy_id_map lm LEFT JOIN cloud_shadow_v2.rights_decision rd ON rd.asset_id=lm.target_resource_id WHERE lm.source_type='legacy.media_assets' AND rd.id IS NULL) missing_rights) AS CHAR)
UNION ALL SELECT 'legacy_source_nonmapped_asset_count', CAST((SELECT COUNT(*) FROM cloud_shadow_v2.asset_source ast JOIN cloud_shadow_v2.source s ON s.id=ast.source_id AND s.source_code='LEGACY-DB' LEFT JOIN cloud_shadow_v2.legacy_id_map lm ON lm.target_resource_id=ast.asset_id AND lm.source_type='legacy.media_assets' WHERE lm.id IS NULL) AS CHAR)
UNION ALL SELECT 'v2_user_count', CAST((SELECT COUNT(*) FROM cloud_shadow_v2.user_account) AS CHAR)
UNION ALL SELECT 'legacy_user_count', CAST((SELECT COUNT(*) FROM cloud_shadow_legacy.users) AS CHAR)
UNION ALL SELECT 'legacy_mock_ai_count', CAST((SELECT COUNT(*) FROM cloud_shadow_legacy.ai_generation_records WHERE provider='mock') AS CHAR)
UNION ALL SELECT 'public_publication_count', CAST((SELECT COUNT(*) FROM cloud_shadow_v2.publication publication_record JOIN cloud_shadow_v2.resource published_resource ON published_resource.id=publication_record.target_resource_id WHERE publication_record.visibility_code='public' AND publication_record.publication_code='published' AND publication_record.published_at IS NOT NULL AND publication_record.published_at <= CURRENT_TIMESTAMP AND publication_record.withdrawn_at IS NULL AND published_resource.lifecycle_code='active') AS CHAR)
UNION ALL SELECT 'public_catalog_zh_hans_count', CAST((SELECT COUNT(*) FROM cloud_shadow_v2.knowledge_entity ke JOIN cloud_shadow_v2.resource r ON r.id=ke.resource_id WHERE r.resource_type_code='cultural_object' AND r.lifecycle_code='active' AND ke.language_code='zh-Hans' AND EXISTS (SELECT 1 FROM cloud_shadow_v2.publication p WHERE p.target_resource_id=r.id AND p.publication_code='published' AND p.visibility_code='public' AND p.withdrawn_at IS NULL)) AS CHAR)
UNION ALL SELECT 'public_catalog_summary_count', CAST((SELECT COUNT(*) FROM cloud_shadow_v2.knowledge_entity ke JOIN cloud_shadow_v2.resource r ON r.id=ke.resource_id WHERE r.resource_type_code='cultural_object' AND r.lifecycle_code='active' AND NULLIF(TRIM(ke.summary),'') IS NOT NULL AND EXISTS (SELECT 1 FROM cloud_shadow_v2.publication p WHERE p.target_resource_id=r.id AND p.publication_code='published' AND p.visibility_code='public' AND p.withdrawn_at IS NULL)) AS CHAR)
UNION ALL SELECT 'public_catalog_source_title_count', CAST((SELECT COUNT(DISTINCT en.entity_id) FROM cloud_shadow_v2.entity_name en JOIN cloud_shadow_v2.resource r ON r.id=en.entity_id WHERE r.resource_type_code='cultural_object' AND r.lifecycle_code='active' AND en.name_type='source_title' AND EXISTS (SELECT 1 FROM cloud_shadow_v2.publication p WHERE p.target_resource_id=r.id AND p.publication_code='published' AND p.visibility_code='public' AND p.withdrawn_at IS NULL)) AS CHAR)
UNION ALL SELECT 'absolute_storage_path_count', CAST((SELECT COUNT(*) FROM cloud_shadow_v2.storage_location WHERE storage_key REGEXP '^[A-Za-z]:[/\\\\]' OR storage_key LIKE '/%') AS CHAR)
UNION ALL SELECT 'orphan_storage_location_count', CAST((SELECT COUNT(*) FROM cloud_shadow_v2.storage_location sl LEFT JOIN cloud_shadow_v2.storage_object so ON so.id=sl.storage_object_id WHERE so.id IS NULL) AS CHAR)
UNION ALL SELECT 'duplicate_storage_sha_count', CAST((SELECT COUNT(*) FROM (SELECT sha256 FROM cloud_shadow_v2.storage_object GROUP BY sha256 HAVING COUNT(*) > 1) duplicate_sha) AS CHAR)
UNION ALL SELECT 'v2_missing_table_comment_count', CAST((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='cloud_shadow_v2' AND table_type='BASE TABLE' AND COALESCE(table_comment,'')='') AS CHAR)
UNION ALL SELECT 'legacy_missing_table_comment_count', CAST((SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='cloud_shadow_legacy' AND table_type='BASE TABLE' AND COALESCE(table_comment,'')='') AS CHAR)
UNION ALL SELECT 'v2_column_count', CAST((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema='cloud_shadow_v2') AS CHAR)
UNION ALL SELECT 'v2_missing_column_comment_count', CAST((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema='cloud_shadow_v2' AND COALESCE(column_comment,'')='') AS CHAR)
UNION ALL SELECT 'chinese_roundtrip_sha256', (SELECT LOWER(SHA2(CONVERT(title USING utf8mb4),256)) FROM cloud_shadow_v2.source WHERE source_code='CS-001');
