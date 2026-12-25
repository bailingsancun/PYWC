SELECT d.code AS dataset_code,
       ds.snapshot_version,
       ds.record_count,
       ds.byte_count,
       LOWER(HEX(ds.manifest_sha256)) AS manifest_sha256
FROM cloud_shadow_v2.dataset d
JOIN cloud_shadow_v2.dataset_snapshot ds ON ds.dataset_id=d.id
ORDER BY d.code;

SELECT source_type,
       COUNT(*) AS mapped_count
FROM cloud_shadow_v2.legacy_id_map
GROUP BY source_type
ORDER BY source_type;

SELECT severity_code,
       issue_code,
       COUNT(*) AS issue_count
FROM cloud_shadow_v2.import_issue
GROUP BY severity_code,issue_code
ORDER BY severity_code,issue_code;

SELECT d.code AS dataset_code,
       sr.status_code,
       COUNT(*) AS record_count
FROM cloud_shadow_v2.staging_record sr
JOIN cloud_shadow_v2.import_batch ib ON ib.id=sr.batch_id
JOIN cloud_shadow_v2.dataset_snapshot ds ON ds.id=ib.snapshot_id
JOIN cloud_shadow_v2.dataset d ON d.id=ds.dataset_id
GROUP BY d.code,sr.status_code
ORDER BY d.code,sr.status_code;
