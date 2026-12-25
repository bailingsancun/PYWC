"""Validate the compact gallery source scene inside Blender.

Example::

    blender -b art-source/gallery/compact-v1/cloud-shadow-compact-gallery-v1.blend \
      --python tools/compact_gallery/validate_scene.py -- \
      --report qa-screenshots/compact-gallery-scene-report.json
"""

from __future__ import annotations

import argparse
import json
import math
import sys
from collections import Counter
from pathlib import Path

import bpy


SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from contract import (  # noqa: E402
    ANCHOR_FIELDS,
    COLLECTIONS,
    COLLISION_COUNT_RANGE,
    EXPECTED_COUNTS,
    QA_CAMERA_COUNT_RANGE,
    SCENE_BUDGETS,
    expected_anchor_metadata,
    expected_anchor_names,
    project_root,
)


ROOT = project_root(__file__)
DEFAULT_REPORT = ROOT / "qa-screenshots" / "compact-gallery-scene-report.json"
LICENSE_MANIFEST = ROOT / "art-source" / "gallery" / "compact-v1" / "asset-licenses.json"
SOURCE_ROOT = LICENSE_MANIFEST.parent


def parse_args() -> argparse.Namespace:
    args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--profile", choices=("desktop", "mobile"), default="desktop")
    parser.add_argument("--report", type=Path, default=DEFAULT_REPORT)
    parser.add_argument("--strict-warnings", action="store_true")
    return parser.parse_args(args)


def applies_to_profile(obj, profile: str) -> bool:
    declared = str(obj.get("runtimeProfile", "all")).lower()
    if profile == "desktop" and declared == "mobile":
        return False
    if profile == "mobile" and (declared == "desktop" or bool(obj.get("mobileExclude", False))):
        return False
    return True


def triangle_count(obj, depsgraph) -> int:
    """Count evaluated runtime geometry, including visible modifiers."""

    evaluated = obj.evaluated_get(depsgraph)
    mesh = evaluated.to_mesh()
    try:
        return sum(max(0, len(polygon.vertices) - 2) for polygon in mesh.polygons)
    finally:
        evaluated.to_mesh_clear()


def load_license_manifest(messages):
    if not LICENSE_MANIFEST.exists():
        messages.append(
            {
                "severity": "error",
                "code": "license-manifest-missing",
                "message": f"Missing asset license manifest: {LICENSE_MANIFEST}",
            }
        )
        return set(), []
    try:
        payload = json.loads(LICENSE_MANIFEST.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        messages.append(
            {
                "severity": "error",
                "code": "license-manifest-invalid",
                "message": f"Cannot read asset license manifest: {exc}",
            }
        )
        return set(), []
    records = payload.get("assets", [])
    ids = {str(asset.get("id")) for asset in records if asset.get("id")}
    patterns = [
        str(pattern).lower()
        for asset in records
        for pattern in asset.get("matchPatterns", [])
        if pattern
    ]
    return ids, patterns


def validate_scene(profile="desktop") -> dict:
    messages: list[dict] = []

    def emit(severity, code, message, objects=None):
        item = {"severity": severity, "code": code, "message": message}
        if objects:
            item["objects"] = list(objects)[:30]
        messages.append(item)

    collection_names = {collection.name for collection in bpy.data.collections}
    missing_collections = [name for name in COLLECTIONS if name not in collection_names]
    if missing_collections:
        emit("error", "collections-missing", "Required collections are missing.", missing_collections)

    object_names = [obj.name for obj in bpy.data.objects]
    duplicates = [name for name, count in Counter(object_names).items() if count > 1]
    if duplicates:
        emit("error", "object-names-duplicate", "Object names must be unique.", duplicates)

    for prefix, expected in EXPECTED_COUNTS.items():
        actual = sum(name.startswith(prefix) for name in object_names)
        if actual != expected:
            emit(
                "error",
                "semantic-count",
                f"{prefix} expected {expected}, found {actual}.",
            )

    anchors = [obj for obj in bpy.data.objects if obj.name.startswith("ANCHOR_")]
    expected_anchors = set(expected_anchor_names())
    actual_anchors = {obj.name for obj in anchors}
    if expected_anchors != actual_anchors:
        missing = sorted(expected_anchors - actual_anchors)
        extra = sorted(actual_anchors - expected_anchors)
        if missing:
            emit("error", "anchors-missing", "Required content anchors are missing.", missing)
        if extra:
            emit("error", "anchors-extra", "Unexpected content anchors found.", extra)

    for anchor in anchors:
        missing_fields = [field for field in ANCHOR_FIELDS if field not in anchor]
        if missing_fields:
            emit(
                "error",
                "anchor-extras-missing",
                f"{anchor.name} is missing extras: {', '.join(missing_fields)}.",
            )
        radius = anchor.get("interactionRadius")
        if not isinstance(radius, (int, float)) or not 1.0 <= float(radius) <= 4.0:
            emit("error", "anchor-radius-invalid", f"{anchor.name} has invalid interactionRadius {radius!r}.")

        expected_metadata = expected_anchor_metadata().get(anchor.name, {})
        mismatches = [
            f"{key}={anchor.get(key)!r} (expected {value!r})"
            for key, value in expected_metadata.items()
            if anchor.get(key) != value
        ]
        if mismatches:
            emit(
                "error",
                "anchor-extras-invalid",
                f"{anchor.name} has invalid contract metadata: {', '.join(mismatches)}.",
            )

    zone_nodes = [obj for obj in bpy.data.objects if obj.name.startswith("ZONE_")]
    non_mesh_zones = [obj.name for obj in zone_nodes if obj.type != "MESH"]
    if non_mesh_zones:
        emit("error", "zone-volume-missing", "ZONE nodes must be mesh volumes for Box3 extraction.", non_mesh_zones)

    collisions = [obj for obj in bpy.data.objects if obj.name.startswith("COLLISION_")]
    if not COLLISION_COUNT_RANGE[0] <= len(collisions) <= COLLISION_COUNT_RANGE[1]:
        emit(
            "error",
            "collision-count",
            f"Collision proxies must total {COLLISION_COUNT_RANGE[0]}-{COLLISION_COUNT_RANGE[1]}, found {len(collisions)}.",
        )
    non_mesh_collisions = [obj.name for obj in collisions if obj.type != "MESH"]
    if non_mesh_collisions:
        emit("error", "collision-not-mesh", "Collision proxies must be mesh boxes.", non_mesh_collisions)

    qa_collection = bpy.data.collections.get("CSG_90_QA")
    qa_cameras = [obj for obj in qa_collection.all_objects if obj.type == "CAMERA"] if qa_collection else []
    if not QA_CAMERA_COUNT_RANGE[0] <= len(qa_cameras) <= QA_CAMERA_COUNT_RANGE[1]:
        emit(
            "error",
            "qa-camera-count",
            f"QA cameras must total {QA_CAMERA_COUNT_RANGE[0]}-{QA_CAMERA_COUNT_RANGE[1]}, found {len(qa_cameras)}.",
        )

    visible_meshes = [
        obj
        for obj in bpy.data.objects
        if obj.type == "MESH"
        and not obj.name.startswith(("ZONE_", "COLLISION_"))
        and not bool(obj.get("runtimeExclude", False))
        and applies_to_profile(obj, profile)
    ]
    unscaled = [
        obj.name
        for obj in visible_meshes
        if any(abs(float(component) - 1.0) > 1e-4 for component in obj.scale)
    ]
    if unscaled:
        emit("error", "mesh-scale-unapplied", "Visible mesh scales must be applied.", unscaled)

    missing_uv = [obj.name for obj in visible_meshes if not obj.data.uv_layers]
    if missing_uv:
        emit("error", "mesh-uv-missing", "Visible meshes require a UV map.", missing_uv)

    empty_meshes = [obj.name for obj in visible_meshes if not obj.data.polygons]
    if empty_meshes:
        emit("error", "mesh-empty", "Visible mesh objects contain no polygons.", empty_meshes)

    depsgraph = bpy.context.evaluated_depsgraph_get()
    triangles = sum(triangle_count(obj, depsgraph) for obj in visible_meshes)
    material_names = {
        slot.material.name
        for obj in visible_meshes
        for slot in obj.material_slots
        if slot.material is not None
    }
    budget = SCENE_BUDGETS[profile]
    if triangles > budget["triangles"]:
        emit("error", "triangle-budget", f"{triangles:,} triangles exceed {profile} budget {budget['triangles']:,}.")
    # The mobile exporter joins non-contract Details/Hero meshes after the
    # profile filter has been applied.  The authored scene therefore contains
    # more editable source objects than the mobile runtime draw-call budget,
    # while the exported GLBs are checked against that budget by
    # ``validate_glb.py``.  Desktop does not rely on that source-to-runtime
    # reduction to meet its mesh-object budget, so keep the early guard there.
    if profile == "desktop" and len(visible_meshes) > budget["mesh_objects"]:
        emit("error", "mesh-budget", f"{len(visible_meshes)} meshes exceed {profile} budget {budget['mesh_objects']}.")
    if len(material_names) > budget["materials"]:
        emit("error", "material-budget", f"{len(material_names)} materials exceed {profile} budget {budget['materials']}.")

    missing_images = []
    external_source_images = []
    oversized_images = []
    for image in bpy.data.images:
        if image.source == "FILE" and image.filepath:
            path = Path(bpy.path.abspath(image.filepath)).resolve()
            if not path.exists():
                missing_images.append(f"{image.name}: {path}")
            try:
                path.relative_to(SOURCE_ROOT)
            except ValueError:
                external_source_images.append(f"{image.name}: {path}")
        width, height = image.size[:2]
        # Mobile textures are generated from the desktop-first sources by the
        # export pipeline's deterministic resize stage (currently 512 px).
        # Reject oversized desktop sources here; validate the resized mobile
        # payload, compression and aggregate transfer budget at GLB stage.
        if profile == "desktop" and max(width, height) > budget["texture_max_dimension"]:
            oversized_images.append(f"{image.name}: {width}x{height}")
    if missing_images:
        emit("error", "texture-file-missing", "Referenced texture files are missing.", missing_images)
    if external_source_images:
        emit(
            "error",
            "texture-source-location",
            "Source textures must live under art-source/gallery/compact-v1.",
            external_source_images,
        )
    if oversized_images:
        emit("error", "texture-resolution", f"Textures exceed {profile} dimension budget.", oversized_images)

    transparent_texture_names = []
    for mat in bpy.data.materials:
        if not mat.use_nodes or float(mat.diffuse_color[3]) >= 0.999:
            continue
        shader = mat.node_tree.nodes.get("Principled BSDF")
        if not shader or "Base Color" not in shader.inputs:
            continue
        for link in shader.inputs["Base Color"].links:
            image = getattr(link.from_node, "image", None)
            if image and "_UASTC_" not in f"{image.name} {image.filepath}":
                transparent_texture_names.append(f"{mat.name}: {image.name}")
    if transparent_texture_names:
        emit(
            "error",
            "transparent-texture-profile",
            "Transparent Base Color textures must include `_UASTC_` in their image/file name.",
            transparent_texture_names,
        )

    license_ids, license_patterns = load_license_manifest(messages)
    unknown_licenses = sorted(
        {
            str(obj.get("licenseAssetId"))
            for obj in bpy.data.objects
            if obj.get("licenseAssetId") and str(obj.get("licenseAssetId")) not in license_ids
        }
    )
    if unknown_licenses:
        emit("error", "asset-license-unknown", "Objects reference unknown license records.", unknown_licenses)
    unlicensed_images = []
    for image in bpy.data.images:
        if image.source != "FILE" or not image.filepath:
            continue
        identity = f"{image.name} {image.filepath}".lower()
        if not any(pattern in identity for pattern in license_patterns):
            unlicensed_images.append(f"{image.name}: {image.filepath}")
    if unlicensed_images:
        emit(
            "error",
            "texture-license-missing",
            "External images are not covered by an asset license matchPattern.",
            unlicensed_images,
        )

    lights = [obj for obj in bpy.data.objects if obj.type == "LIGHT"]
    runtime_lights = [obj for obj in lights if not bool(obj.get("runtimeExclude", False))]
    bake_lights = [obj for obj in lights if bool(obj.get("bakeOnly", False))]
    invalid_excluded_lights = [
        obj.name
        for obj in lights
        if bool(obj.get("runtimeExclude", False)) and not bool(obj.get("bakeOnly", False))
    ]
    suns = [obj for obj in runtime_lights if obj.data.type == "SUN"]
    spots = [obj for obj in runtime_lights if obj.data.type == "SPOT"]
    if len(suns) != 1:
        emit("error", "directional-light-count", f"Expected one SUN, found {len(suns)}.")
    if len(spots) > 8:
        emit("error", "spot-light-count", f"Expected at most eight SPOT lights, found {len(spots)}.")
    shadow_spots = [obj.name for obj in spots if bool(getattr(obj.data, "use_shadow", False))]
    if shadow_spots:
        emit("warning", "spot-light-shadow", "Runtime spot lights should not cast shadows.", shadow_spots)
    if invalid_excluded_lights:
        emit(
            "error",
            "excluded-light-role",
            "Excluded lights must explicitly be tagged bakeOnly.",
            invalid_excluded_lights,
        )
    lighting_revision = str(bpy.context.scene.get("csgLightingRevision", ""))
    if lighting_revision and not 24 <= len(bake_lights) <= 48:
        emit(
            "error",
            "bake-light-count",
            f"Authored indoor rig requires 24-48 bake-only lights, found {len(bake_lights)}.",
        )
    leaked_bake_lights = [obj.name for obj in bake_lights if not bool(obj.get("runtimeExclude", False))]
    if leaked_bake_lights:
        emit("error", "bake-light-runtime-leak", "Bake-only lights must be excluded from runtime.", leaked_bake_lights)
    if lighting_revision:
        lighting_stage = str(bpy.context.scene.get("csgLightingStage", ""))
        lightmap_resolution = int(bpy.context.scene.get("csgLightmapResolution", 0) or 0)
        lightmap_samples = int(bpy.context.scene.get("csgLightmapSamples", 0) or 0)
        baked_materials = [mat.name for mat in bpy.data.materials if mat.get("csgLightmapOwner") == lighting_revision]
        baked_images = [image for image in bpy.data.images if image.get("csgLightmapOwner") == lighting_revision]
        if lighting_stage != "baked-final":
            emit(
                "error",
                "lightmap-not-final",
                f"Lighting stage is {lighting_stage!r}; a 2K bake with at least 96 samples is required.",
            )
        if lightmap_resolution != 2048 or lightmap_samples < 96:
            emit(
                "error",
                "lightmap-quality",
                f"Shell light map is {lightmap_resolution}px/{lightmap_samples} samples; expected 2048px/96+.",
            )
        if not 3 <= len(baked_materials) <= 6:
            emit(
                "error",
                "lightmap-material-count",
                f"Expected 3-6 large-surface baked materials, found {len(baked_materials)}.",
                baked_materials,
            )
        if len(baked_images) != 1:
            emit("error", "lightmap-image-count", f"Expected one shell light-map image, found {len(baked_images)}.")
        else:
            image = baked_images[0]
            width, height = image.size[:2]
            if (width, height) != (2048, 2048):
                emit("error", "lightmap-image-size", f"Baked image is {width}x{height}; expected 2048x2048.")
            atlas_path = Path(bpy.path.abspath(image.filepath_raw or image.filepath)).resolve()
            if not atlas_path.exists():
                emit("error", "lightmap-file-missing", f"Baked light-map file is missing: {atlas_path}")

    stats = {
        "profile": profile,
        "objects": len(bpy.data.objects),
        "visibleMeshes": len(visible_meshes),
        "triangles": triangles,
        "materials": len(material_names),
        "images": len(bpy.data.images),
        "anchors": len(anchors),
        "collisions": len(collisions),
        "qaCameras": len(qa_cameras),
        "lights": len(lights),
        "runtimeLights": len(runtime_lights),
        "bakeLights": len(bake_lights),
        "lightingStage": str(bpy.context.scene.get("csgLightingStage", "")),
        "lightmapResolution": int(bpy.context.scene.get("csgLightmapResolution", 0) or 0),
        "lightmapSamples": int(bpy.context.scene.get("csgLightmapSamples", 0) or 0),
    }
    errors = sum(message["severity"] == "error" for message in messages)
    warnings = sum(message["severity"] == "warning" for message in messages)
    return {"ok": errors == 0, "errors": errors, "warnings": warnings, "stats": stats, "messages": messages}


def write_report(result: dict, path: Path) -> None:
    path = path.resolve()
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def main():
    args = parse_args()
    result = validate_scene(args.profile)
    write_report(result, args.report)
    print(json.dumps(result, ensure_ascii=False, indent=2))
    if not result["ok"] or (args.strict_warnings and result["warnings"]):
        raise SystemExit(1)


if __name__ == "__main__":
    main()
