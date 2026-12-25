-- name: GetRenditionLocation :one
SELECT candidate.asset_public_id_hex, candidate.asset_visibility, candidate.location_visibility,
       candidate.root_config_key, candidate.storage_key, candidate.media_type, candidate.byte_count
FROM (
  SELECT HEX(ar.public_id) AS asset_public_id_hex, ar.visibility_code AS asset_visibility,
         sl.visibility_code AS location_visibility, sp.root_config_key, sl.storage_key,
         COALESCE(so.media_type, 'application/octet-stream') AS media_type, so.byte_count, 0 AS priority
  FROM resource ar
  JOIN asset a ON a.resource_id = ar.id
  JOIN rendition r ON r.asset_id = a.resource_id AND r.status_code = 'succeeded'
  JOIN rendition_profile rp ON rp.id = r.profile_id AND rp.code = sqlc.arg(profile_code)
  JOIN storage_object so ON so.id = r.storage_object_id
  JOIN storage_location sl ON sl.storage_object_id = so.id AND sl.lifecycle_code = 'active'
  JOIN storage_provider sp ON sp.id = sl.provider_id AND sp.lifecycle_code = 'active'
  WHERE ar.public_id = UNHEX(REPLACE(sqlc.arg(asset_public_id), '-', '')) AND ar.lifecycle_code = 'active'
  UNION ALL
  SELECT HEX(ar.public_id), ar.visibility_code, sl.visibility_code, sp.root_config_key, sl.storage_key,
         COALESCE(so.media_type, 'application/octet-stream'), so.byte_count, 1 AS priority
  FROM resource ar
  JOIN asset a ON a.resource_id = ar.id
  JOIN asset_file af ON af.asset_id = a.resource_id
  JOIN storage_object so ON so.id = af.storage_object_id
  JOIN storage_location sl ON sl.storage_object_id = so.id AND sl.lifecycle_code = 'active'
  JOIN storage_provider sp ON sp.id = sl.provider_id AND sp.lifecycle_code = 'active'
  WHERE ar.public_id = UNHEX(REPLACE(sqlc.arg(asset_public_id), '-', '')) AND ar.lifecycle_code = 'active'
) candidate
ORDER BY candidate.priority, candidate.location_visibility = 'public' DESC
LIMIT 1;
