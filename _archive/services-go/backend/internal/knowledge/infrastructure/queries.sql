-- name: ListEntities :many
SELECT r.id AS resource_id, HEX(r.public_id) AS public_id_hex, r.resource_type_code,
       r.visibility_code, r.review_code, r.created_at,
       ke.canonical_name, ke.summary,
       COALESCE(p.standard_code, pp.standard_code) AS place_code,
       t.tradition_code,
       rp.map_region_name, rp.school_code, rp.school_name,
       COALESCE(co.date_label, he.date_label, CAST(he.start_year AS CHAR)) AS period_code
FROM resource r
JOIN knowledge_entity ke ON ke.resource_id = r.id
LEFT JOIN place p ON p.resource_id = r.id
LEFT JOIN cultural_object co ON co.resource_id = r.id
LEFT JOIN historical_event he ON he.resource_id = r.id
LEFT JOIN tradition t ON t.resource_id = r.id
LEFT JOIN regional_profile rp ON rp.tradition_id = t.resource_id
LEFT JOIN place pp ON pp.resource_id = COALESCE(co.primary_place_id, he.primary_place_id, t.primary_place_id)
WHERE r.lifecycle_code = 'active'
  AND (sqlc.arg(entity_type) = '' OR r.resource_type_code = sqlc.arg(entity_type))
  AND (
    sqlc.arg(search_query) = ''
    OR ke.canonical_name LIKE CONCAT('%', sqlc.arg(search_query), '%')
    OR ke.summary LIKE CONCAT('%', sqlc.arg(search_query), '%')
    OR EXISTS (
      SELECT 1 FROM entity_name search_name
      WHERE search_name.entity_id = r.id
        AND search_name.name LIKE CONCAT('%', sqlc.arg(search_query), '%')
    )
  )
  AND (sqlc.arg(place_code) = '' OR COALESCE(p.standard_code, pp.standard_code, '') = sqlc.arg(place_code))
  AND (sqlc.arg(tradition_code) = '' OR COALESCE(t.tradition_code, '') = sqlc.arg(tradition_code))
  AND (sqlc.arg(period_code) = '' OR COALESCE(co.date_label, he.date_label, CAST(he.start_year AS CHAR), '') LIKE CONCAT('%', sqlc.arg(period_code), '%'))
  AND (
    (sqlc.arg(visibility) = 'internal' AND r.visibility_code IN ('internal','public'))
    OR
    (sqlc.arg(visibility) = 'public' AND EXISTS (
      SELECT 1 FROM publication pub
      WHERE pub.target_resource_id = r.id AND pub.channel_code = 'web'
        AND pub.publication_code = 'published' AND pub.visibility_code = 'public'
        AND pub.published_at IS NOT NULL AND pub.published_at <= CURRENT_TIMESTAMP
        AND pub.withdrawn_at IS NULL
    ))
  )
ORDER BY
  CASE WHEN sqlc.arg(sort_code) = 'name' THEN ke.canonical_name END ASC,
  CASE WHEN sqlc.arg(sort_code) = 'name-desc' THEN ke.canonical_name END DESC,
  CASE WHEN sqlc.arg(sort_code) = 'oldest' AND r.resource_type_code = 'historical_event' AND he.start_year IS NULL THEN 0
       WHEN sqlc.arg(sort_code) = 'oldest' AND r.resource_type_code = 'historical_event' THEN 1
       WHEN sqlc.arg(sort_code) = 'oldest' THEN 2 END ASC,
  CASE WHEN sqlc.arg(sort_code) = 'oldest' THEN he.start_year END ASC,
  CASE WHEN sqlc.arg(sort_code) = 'oldest' THEN r.created_at END ASC,
  CASE WHEN sqlc.arg(sort_code) = 'newest' THEN he.start_year END DESC,
  CASE WHEN sqlc.arg(sort_code) = 'newest' THEN r.created_at END DESC,
  r.id ASC
LIMIT ?, ?;

-- name: CountEntities :one
SELECT COUNT(*)
FROM resource r
JOIN knowledge_entity ke ON ke.resource_id = r.id
LEFT JOIN place p ON p.resource_id = r.id
LEFT JOIN cultural_object co ON co.resource_id = r.id
LEFT JOIN historical_event he ON he.resource_id = r.id
LEFT JOIN tradition t ON t.resource_id = r.id
LEFT JOIN place pp ON pp.resource_id = COALESCE(co.primary_place_id, he.primary_place_id, t.primary_place_id)
WHERE r.lifecycle_code = 'active'
  AND (sqlc.arg(entity_type) = '' OR r.resource_type_code = sqlc.arg(entity_type))
  AND (
    sqlc.arg(search_query) = ''
    OR ke.canonical_name LIKE CONCAT('%', sqlc.arg(search_query), '%')
    OR ke.summary LIKE CONCAT('%', sqlc.arg(search_query), '%')
    OR EXISTS (
      SELECT 1 FROM entity_name search_name
      WHERE search_name.entity_id = r.id
        AND search_name.name LIKE CONCAT('%', sqlc.arg(search_query), '%')
    )
  )
  AND (sqlc.arg(place_code) = '' OR COALESCE(p.standard_code, pp.standard_code, '') = sqlc.arg(place_code))
  AND (sqlc.arg(tradition_code) = '' OR COALESCE(t.tradition_code, '') = sqlc.arg(tradition_code))
  AND (sqlc.arg(period_code) = '' OR COALESCE(co.date_label, he.date_label, CAST(he.start_year AS CHAR), '') LIKE CONCAT('%', sqlc.arg(period_code), '%'))
  AND (
    (sqlc.arg(visibility) = 'internal' AND r.visibility_code IN ('internal','public'))
    OR
    (sqlc.arg(visibility) = 'public' AND EXISTS (
      SELECT 1 FROM publication pub
      WHERE pub.target_resource_id = r.id AND pub.channel_code = 'web'
        AND pub.publication_code = 'published' AND pub.visibility_code = 'public'
        AND pub.published_at IS NOT NULL AND pub.published_at <= CURRENT_TIMESTAMP
        AND pub.withdrawn_at IS NULL
    ))
  );

-- name: GetEntity :one
SELECT r.id AS resource_id, HEX(r.public_id) AS public_id_hex, r.resource_type_code,
       r.visibility_code, r.review_code, r.created_at,
       ke.canonical_name, ke.summary,
       p.place_kind, p.standard_code, parent_ke.canonical_name AS parent_place_name,
       t.tradition_code, tradition_place_ke.canonical_name AS tradition_place_name,
       rp.map_region_name, rp.school_code, rp.school_name, rp.popular_areas,
       rp.styling_features, rp.coloring_features, rp.singing_features,
       rp.representative_plays, rp.heritage_level, rp.source_note,
       co.date_label AS object_date_label, co.culture_label, co.medium_text, co.dimensions_text,
       co.department, co.credit_line, holder_ke.canonical_name AS holding_organization_name,
       he.start_year, he.end_year, he.date_label AS history_date_label,
       history_place_ke.canonical_name AS history_place_name
FROM resource r
JOIN knowledge_entity ke ON ke.resource_id = r.id
LEFT JOIN place p ON p.resource_id = r.id
LEFT JOIN knowledge_entity parent_ke ON parent_ke.resource_id = p.parent_place_id
LEFT JOIN tradition t ON t.resource_id = r.id
LEFT JOIN knowledge_entity tradition_place_ke ON tradition_place_ke.resource_id = t.primary_place_id
LEFT JOIN regional_profile rp ON rp.tradition_id = t.resource_id
LEFT JOIN cultural_object co ON co.resource_id = r.id
LEFT JOIN knowledge_entity holder_ke ON holder_ke.resource_id = co.holding_organization_id
LEFT JOIN historical_event he ON he.resource_id = r.id
LEFT JOIN knowledge_entity history_place_ke ON history_place_ke.resource_id = he.primary_place_id
WHERE r.public_id = UNHEX(REPLACE(sqlc.arg(public_id), '-', ''))
  AND r.lifecycle_code = 'active'
  AND (
    (sqlc.arg(visibility) = 'internal' AND r.visibility_code IN ('internal','public'))
    OR
    (sqlc.arg(visibility) = 'public' AND EXISTS (
      SELECT 1 FROM publication pub
      WHERE pub.target_resource_id = r.id AND pub.channel_code = 'web'
        AND pub.publication_code = 'published' AND pub.visibility_code = 'public'
        AND pub.published_at IS NOT NULL AND pub.published_at <= CURRENT_TIMESTAMP
        AND pub.withdrawn_at IS NULL
    ))
  )
LIMIT 1;

-- name: ListCraftSteps :many
SELECT step_order, name, description FROM craft_step WHERE process_id = ? ORDER BY step_order;

-- name: ListEntitySources :many
SELECT HEX(s.public_id) AS public_id_hex, s.title, s.source_type, s.publisher,
       s.canonical_url, s.license_text, COALESCE(s.verification_status, 'unverified') AS verification_status,
       c.locator
FROM citation c
JOIN source s ON s.id = c.source_id
WHERE c.target_resource_id = ?
ORDER BY s.title;

-- name: ListEntityMedia :many
SELECT HEX(ar.public_id) AS asset_public_id_hex, a.title, a.license_code, mb.caption,
       COALESCE(att.attribution_text, '') AS attribution_text, att.attribution_url,
       COALESCE(rd.rights_code, 'unknown') AS rights_code
FROM media_binding mb
JOIN asset a ON a.resource_id = mb.asset_id
JOIN resource ar ON ar.id = a.resource_id
LEFT JOIN attribution_requirement att ON att.asset_id = a.resource_id AND att.is_required = 1
LEFT JOIN rights_decision rd ON rd.id = (
  SELECT rd2.id FROM rights_decision rd2 WHERE rd2.asset_id = a.resource_id ORDER BY rd2.decided_at DESC, rd2.id DESC LIMIT 1
)
WHERE mb.target_resource_id = ? AND ar.lifecycle_code = 'active'
ORDER BY mb.sort_order, mb.id;

-- name: ListEntityRelations :many
SELECT HEX(er.public_id) AS relation_public_id_hex, er.relation_type,
       CASE WHEN er.from_entity_id = sqlc.arg(entity_id) THEN 'outgoing' ELSE 'incoming' END AS direction,
       other.id AS other_resource_id, HEX(other.public_id) AS other_public_id_hex,
       other.resource_type_code, other.visibility_code, other.review_code,
       other_ke.canonical_name, other_ke.summary,
       COALESCE(HEX(s.public_id), '') AS source_public_id_hex, s.title AS source_title, s.source_type,
       s.publisher, s.canonical_url, s.license_text, COALESCE(s.verification_status, 'unverified') AS verification_status
FROM entity_relation er
JOIN resource other ON other.id = CASE WHEN er.from_entity_id = sqlc.arg(entity_id) THEN er.to_entity_id ELSE er.from_entity_id END
JOIN knowledge_entity other_ke ON other_ke.resource_id = other.id
LEFT JOIN source s ON s.id = er.source_id
WHERE (er.from_entity_id = sqlc.arg(entity_id) OR er.to_entity_id = sqlc.arg(entity_id))
  AND other.lifecycle_code = 'active'
  AND (
    (sqlc.arg(visibility) = 'internal' AND other.visibility_code IN ('internal','public'))
    OR
    (sqlc.arg(visibility) = 'public' AND EXISTS (
      SELECT 1 FROM publication pub
      WHERE pub.target_resource_id = other.id AND pub.channel_code = 'web'
        AND pub.publication_code = 'published' AND pub.visibility_code = 'public'
        AND pub.published_at IS NOT NULL AND pub.published_at <= CURRENT_TIMESTAMP
        AND pub.withdrawn_at IS NULL
    ))
  )
ORDER BY er.relation_type, other_ke.canonical_name;
