"""Add the authored spatial-density pass to the compact gallery source.

The bootstrap established scale and runtime semantics, but its large open floor
read as an empty technical shell.  This idempotent pass adds a restrained entry
sequence, overhead bay thresholds and one physical exhibit ensemble per theme.
It also moves the five character puppets onto a dedicated freestanding shadow
theatre so they read as Hero assets instead of tiny wall decorations.

The pass only touches objects tagged with ``spatialRefinementVersion`` (or the
fixed ``CSG_R2_`` / ``COLLISION_R2_`` prefixes), the five named character roots,
and the six zone QA cameras.  It never rebuilds the scene or its semantic nodes.

Run only after saving a source snapshot::

    blender -b art-source/gallery/compact-v1/cloud-shadow-compact-gallery-v1.blend \
      --python tools/compact_gallery/refine_spatial_layers.py
"""

from __future__ import annotations

import json
import math

import bmesh
import bpy
from mathutils import Matrix, Vector


VERSION = "compact-spatial-r2"
LICENSE_ID = "self-authored-spatial-refinement"
ARCH_COLLECTION = "CSG_10_Architecture"
PROP_COLLECTION = "CSG_40_Props"
HERO_COLLECTION = "CSG_30_Hero_Assets"
COLLISION_COLLECTION = "CSG_50_Collision"
QA_COLLECTION = "CSG_90_QA"

MATERIAL_NAMES = {
    "bronze": "CSG_MAT_aged_bronze",
    "paper": "CSG_MAT_rice_paper",
    "backlit": "CSG_MAT_backlit_paper",
    "stone": "CSG_MAT_dark_honed_stone",
    "wood": "CSG_MAT_deep_walnut",
    "glass": "CSG_MAT_low_reflection_glass",
    "teal": "CSG_MAT_teal_data_light",
    "leather": "CSG_MAT_shadow_leather",
    "cinnabar": "CSG_MAT_muted_cinnabar",
    "plaster": "CSG_MAT_warm_mineral_plaster",
    "proxy": "CSG_MAT_runtime_proxy",
}


def box(position, size, material, yaw=0.0):
    return {
        "kind": "box",
        "position": position,
        "size": size,
        "material": material,
        "yaw": yaw,
    }


def cylinder(position, radius, height, material, segments=24):
    return {
        "kind": "cylinder",
        "position": position,
        "radius": radius,
        "height": height,
        "segments": segments,
        "material": material,
    }


def bar_between(start, end, width, height, material):
    x1, y1, z1 = start
    x2, y2, z2 = end
    dx = x2 - x1
    dy = y2 - y1
    length = math.hypot(dx, dy)
    return box(
        ((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2),
        (length, width, height),
        material,
        math.atan2(dy, dx),
    )


def require_scene_contract():
    missing_collections = [
        name
        for name in (ARCH_COLLECTION, PROP_COLLECTION, HERO_COLLECTION, COLLISION_COLLECTION, QA_COLLECTION)
        if bpy.data.collections.get(name) is None
    ]
    missing_materials = [name for name in MATERIAL_NAMES.values() if bpy.data.materials.get(name) is None]
    if missing_collections or missing_materials:
        raise RuntimeError(
            "Spatial refinement requires the canonical compact gallery. "
            f"Missing collections={missing_collections}, materials={missing_materials}"
        )


def remove_previous_pass():
    removed = []
    for obj in list(bpy.data.objects):
        if not (
            obj.name.startswith("CSG_R2_")
            or obj.name.startswith("COLLISION_R2_")
            # Supersede the smaller interim layout audit pass.  Keeping both
            # would duplicate the entry screen, Hero stage and three collision
            # proxies, while still leaving four themes under-authored.
            or obj.name.startswith("CSG_LAYOUT_")
            or obj.name.startswith("COLLISION_layout_")
            or obj.get("spatialRefinementVersion")
        ):
            continue
        removed.append(obj.name)
        data = obj.data if obj.type == "MESH" else None
        bpy.data.objects.remove(obj, do_unlink=True)
        if data and data.users == 0:
            bpy.data.meshes.remove(data)
    return removed


def material_index(material_keys):
    ordered = []
    for key in material_keys:
        if key not in ordered:
            ordered.append(key)
    return ordered, {key: index for index, key in enumerate(ordered)}


def create_module(name, collection_name, parts, *, bevel=0.008, mobile_exclude=False, runtime_asset=None):
    collection = bpy.data.collections[collection_name]
    ordered_materials, material_indices = material_index(part["material"] for part in parts)
    bm = bmesh.new()

    for part in parts:
        position = Vector(part["position"])
        if part["kind"] == "box":
            transform = (
                Matrix.Translation(position)
                @ Matrix.Rotation(float(part.get("yaw", 0.0)), 4, "Z")
                @ Matrix.Diagonal(Vector((*part["size"], 1.0)))
            )
            result = bmesh.ops.create_cube(bm, size=1.0, matrix=transform)
        elif part["kind"] == "cylinder":
            transform = (
                Matrix.Translation(position)
                @ Matrix.Diagonal(
                    Vector((part["radius"], part["radius"], part["height"], 1.0))
                )
            )
            result = bmesh.ops.create_cone(
                bm,
                cap_ends=True,
                cap_tris=False,
                segments=int(part.get("segments", 24)),
                radius1=1.0,
                radius2=1.0,
                depth=1.0,
                matrix=transform,
            )
        else:
            raise ValueError(f"Unsupported module part: {part['kind']}")

        faces = {face for vertex in result["verts"] for face in vertex.link_faces}
        for face in faces:
            face.material_index = material_indices[part["material"]]

    bm.normal_update()
    mesh = bpy.data.meshes.new(f"{name}_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    mesh.validate(verbose=False)
    mesh.update()

    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)
    for key in ordered_materials:
        obj.data.materials.append(bpy.data.materials[MATERIAL_NAMES[key]])
    obj["licenseAssetId"] = LICENSE_ID
    obj["spatialRefinementVersion"] = VERSION
    if mobile_exclude:
        obj["mobileExclude"] = True
    if runtime_asset:
        obj["runtimeAsset"] = runtime_asset

    if bevel > 0:
        modifier = obj.modifiers.new(name="CSG authored edge finish", type="BEVEL")
        modifier.width = bevel
        modifier.segments = 2
        modifier.limit_method = "ANGLE"

    create_smart_uv(obj)
    return obj


def create_smart_uv(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.012)
    bpy.ops.object.mode_set(mode="OBJECT")
    obj.select_set(False)


def create_text_mesh(name, body, position, facing, material_key, *, size=0.26):
    bpy.ops.object.text_add(location=position)
    obj = bpy.context.active_object
    obj.name = name
    obj.data.name = f"{name}_Curve"
    obj.data.body = body
    obj.data.align_x = "CENTER"
    obj.data.align_y = "CENTER"
    obj.data.size = size
    obj.data.space_character = 1.04
    obj.data.extrude = 0.006
    obj.data.bevel_depth = 0.0015
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = Vector(facing).to_track_quat("Z", "Y")
    obj.rotation_mode = "XYZ"
    obj.data.materials.append(bpy.data.materials[MATERIAL_NAMES[material_key]])
    obj["licenseAssetId"] = LICENSE_ID
    obj["spatialRefinementVersion"] = VERSION
    for owner in list(obj.users_collection):
        owner.objects.unlink(obj)
    bpy.data.collections[ARCH_COLLECTION].objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.convert(target="MESH")
    obj.data.name = f"{name}_Mesh"
    create_smart_uv(obj)
    return obj


def batch_static_sign_text():
    """Join the eight static labels into one mesh per material.

    Their transforms are baked by Blender's join operation.  This preserves
    all six readable identities while reducing the shared Shell by five draw
    calls, which is the difference between 95 and the mobile budget of 90.
    """

    collection = bpy.data.collections[ARCH_COLLECTION]
    candidates = [
        obj
        for obj in collection.objects
        if obj.type == "MESH"
        and obj.name.startswith(
            (
                "CSG_R2_ARCH_entry_title",
                "CSG_R2_ARCH_entry_subtitle",
                "CSG_R2_ARCH_theme_label_",
            )
        )
    ]
    groups = {}
    for obj in candidates:
        material_name = obj.material_slots[0].material.name if obj.material_slots else "unassigned"
        groups.setdefault(material_name, []).append(obj)

    for material_name, objects in groups.items():
        bpy.ops.object.select_all(action="DESELECT")
        for obj in objects:
            obj.select_set(True)
        active = objects[0]
        bpy.context.view_layer.objects.active = active
        if len(objects) > 1:
            bpy.ops.object.join()
        slug = material_name.removeprefix("CSG_MAT_")
        active.name = f"CSG_R2_ARCH_static_sign_text_{slug}"
        active.data.name = f"{active.name}_Mesh"
        active["licenseAssetId"] = LICENSE_ID
        active["spatialRefinementVersion"] = VERSION
        active.select_set(False)


def build_entry_and_spatial_thresholds():
    portal = [
        # Suspended gate: the existing entry cheeks provide the physical
        # compression, while this layer remains above the walkable opening and
        # therefore needs no extra collision proxy.
        box((-2.96, -6.65, 3.72), (0.12, 0.22, 1.46), "wood"),
        box((2.96, -6.65, 3.72), (0.12, 0.22, 1.46), "wood"),
        box((0.0, -6.65, 3.02), (6.10, 0.22, 0.16), "wood"),
        box((0.0, -6.53, 2.60), (4.50, 0.045, 0.34), "paper"),
        box((0.0, -6.49, 2.40), (4.72, 0.028, 0.025), "bronze"),
        box((-2.63, -6.51, 2.60), (0.032, 0.035, 0.34), "teal"),
        box((2.63, -6.51, 2.60), (0.032, 0.035, 0.34), "teal"),
    ]
    create_module("CSG_R2_ARCH_entry_inner_portal", ARCH_COLLECTION, portal, bevel=0.009)
    create_text_mesh(
        "CSG_R2_ARCH_entry_title",
        "CLOUD SHADOW",
        (0.0, -6.575, 2.66),
        (0.0, -1.0, 0.0),
        "bronze",
        size=0.27,
    )
    create_text_mesh(
        "CSG_R2_ARCH_entry_subtitle",
        "SHADOW PUPPET GALLERY",
        (0.0, -6.578, 2.53),
        (0.0, -1.0, 0.0),
        "cinnabar",
        size=0.105,
    )

    for suffix, x, front_x in (("west", -3.47, -3.38), ("east", 3.47, 3.38)):
        parts = [
            box((x, -9.55, 1.65), (0.055, 1.62, 2.35), "paper"),
            box((front_x, -10.36, 1.65), (0.075, 0.08, 2.55), "wood"),
            box((front_x, -8.74, 1.65), (0.075, 0.08, 2.55), "wood"),
            box((front_x, -9.55, 2.90), (0.075, 1.70, 0.08), "wood"),
            box((front_x, -9.55, 0.40), (0.075, 1.70, 0.08), "wood"),
            box((front_x, -9.55, 1.65), (0.035, 1.22, 0.025), "bronze"),
        ]
        create_module(f"CSG_R2_ARCH_entry_layer_{suffix}", ARCH_COLLECTION, parts, bevel=0.006)

    valances = []
    for x in (-11.45, 11.45):
        for y in (-3.0, 3.0):
            valances.extend(
                [
                    box((x, y, 4.08), (6.35, 0.20, 0.46), "wood"),
                    box((x, y - 0.12, 4.08), (5.85, 0.035, 0.28), "paper"),
                    box((x, y - 0.15, 3.84), (6.05, 0.025, 0.035), "bronze"),
                ]
            )
    create_module("CSG_R2_ARCH_bay_threshold_valances", ARCH_COLLECTION, valances, bevel=0.007)

    theme_blades = []
    sign_specs = (
        (-1, -6.0, "ORIGIN", "bronze"),
        (-1, 0.0, "REGIONS", "teal"),
        (-1, 6.0, "CRAFT", "bronze"),
        (1, 6.0, "CHARACTERS", "bronze"),
        (1, 0.0, "HERITAGE", "bronze"),
        (1, -6.0, "AI LAB", "teal"),
    )
    for side, y, label, accent in sign_specs:
        # Pull the first destinations slightly inward so Origin and AI, not the
        # far Craft/Characters markers, are readable from the spawn camera.
        x = (6.0 if y < -3.0 else 7.10) * side
        theme_blades.extend(
            [
                box((x, y, 3.52), (0.15, 1.28, 1.08), "wood"),
                box((x - side * 0.09, y, 3.52), (0.032, 1.02, 0.82), "backlit"),
                box((x - side * 0.115, y, 3.08), (0.018, 1.08, 0.035), accent),
                box((x, y, 4.38), (0.08, 0.08, 0.70), "wood"),
            ]
        )
        create_text_mesh(
            f"CSG_R2_ARCH_theme_label_{label.lower().replace(' ', '_')}",
            label,
            (x - side * 0.116, y, 3.56),
            (-side, 0.0, 0.0),
            accent,
            size=0.20 if len(label) > 8 else 0.25,
        )
    create_module("CSG_R2_ARCH_six_theme_blades", ARCH_COLLECTION, theme_blades, bevel=0.005)

    compass = []
    for x, y, yaw, material in (
        (-4.35, -2.70, -0.55, "bronze"),
        (-4.55, 0.00, 0.00, "bronze"),
        (-4.35, 2.70, 0.55, "bronze"),
        (4.35, 2.70, math.pi - 0.55, "bronze"),
        (4.55, 0.00, math.pi, "bronze"),
        (4.35, -2.70, math.pi + 0.55, "bronze"),
    ):
        compass.append(box((x, y, 0.018), (0.92, 0.055, 0.018), material, yaw))
    # The compass is an optional desktop finish. Keeping it out of the shared
    # Shell lets the simplified mobile package meet the 90-draw-call ceiling
    # while preserving all architecture, semantics and wayfinding signs.
    create_module(
        "CSG_R2_ARCH_central_compass_inlay",
        ARCH_COLLECTION,
        compass,
        bevel=0.002,
        mobile_exclude=True,
        runtime_asset="details",
    )
    batch_static_sign_text()


def build_origin_ensemble():
    cabinet = [
        box((-13.68, -6.00, 0.55), (1.28, 2.08, 1.02), "wood"),
        box((-13.00, -6.00, 0.56), (0.07, 2.00, 0.92), "paper"),
        box((-12.94, -6.00, 0.08), (0.10, 2.16, 0.12), "stone"),
    ]
    for row, z in enumerate((0.28, 0.55, 0.82)):
        for column, y in enumerate((-6.62, -6.00, -5.38)):
            cabinet.extend(
                [
                    box((-12.94, y, z), (0.035, 0.54, 0.21), "wood"),
                    box((-12.90, y, z), (0.025, 0.16, 0.025), "bronze"),
                ]
            )
    create_module("CSG_R2_PROP_origin_archive_drawers", PROP_COLLECTION, cabinet, bevel=0.006)

    vitrine = [
        box((-9.45, -6.00, 0.24), (1.62, 1.38, 0.44), "stone"),
        box((-9.45, -6.00, 0.48), (1.72, 1.48, 0.055), "bronze"),
        box((-9.45, -6.00, 0.91), (1.48, 1.24, 0.82), "glass"),
        box((-9.45, -6.00, 0.58), (1.20, 0.94, 0.06), "paper", 0.05),
        box((-9.52, -6.02, 0.66), (0.78, 0.52, 0.045), "leather", -0.16),
        box((-9.18, -5.86, 0.70), (0.42, 0.26, 0.035), "cinnabar", 0.22),
    ]
    create_module("CSG_R2_PROP_origin_document_vitrine", PROP_COLLECTION, vitrine, bevel=0.008)

    spine = [
        box((-14.47, -6.00, 3.55), (0.045, 4.18, 0.045), "bronze"),
        box((-14.42, -8.05, 3.55), (0.04, 0.08, 0.24), "backlit"),
        box((-14.42, -3.95, 3.55), (0.04, 0.08, 0.24), "backlit"),
    ]
    for index, y in enumerate((-7.60, -6.95, -6.30, -5.65, -5.00, -4.35)):
        spine.append(box((-14.43, y, 3.55), (0.035, 0.06, 0.12 + (index % 2) * 0.08), "bronze"))
    create_module("CSG_R2_PROP_origin_time_spine", PROP_COLLECTION, spine, bevel=0.002)


def build_regions_ensemble():
    markers = []
    points = [
        (-11.35, -0.62, 1.07),
        (-10.72, 0.22, 1.09),
        (-9.98, -0.20, 1.10),
        (-9.35, 0.62, 1.08),
        (-8.86, -0.54, 1.08),
    ]
    for start, end in zip(points, points[1:]):
        markers.append(bar_between(start, end, 0.045, 0.025, "bronze"))
    for index, point in enumerate(points):
        markers.append(cylinder(point, 0.10 + (index % 2) * 0.035, 0.055, "teal" if index in {1, 3} else "bronze", 20))
    create_module("CSG_R2_PROP_regions_route_map", PROP_COLLECTION, markers, bevel=0.002, mobile_exclude=True)

    samples = []
    for index, y in enumerate((-0.72, 0.08, 0.88)):
        samples.extend(
            [
                box((-8.92, y, 1.03), (0.56, 0.48, 0.09), "wood"),
                box((-8.92, y, 1.18), (0.48, 0.40, 0.24), "glass"),
                box((-8.92, y, 1.10), (0.28, 0.20, 0.035), "leather", 0.18 * (index - 1)),
            ]
        )
    create_module("CSG_R2_PROP_regions_sample_cases", PROP_COLLECTION, samples, bevel=0.005)


def build_craft_ensemble():
    board = [
        box((-13.52, 6.00, 1.73), (0.13, 3.15, 1.42), "wood"),
        box((-13.43, 6.00, 1.73), (0.045, 2.86, 1.18), "paper"),
        box((-13.39, 6.00, 2.36), (0.025, 3.00, 0.035), "bronze"),
    ]
    for index, y in enumerate((5.05, 5.43, 5.81, 6.19, 6.57, 6.95)):
        board.extend(
            [
                box((-13.35, y, 1.72), (0.035, 0.065, 0.62 - (index % 2) * 0.10), "bronze", 0.06 * (index - 2)),
                box((-13.32, y, 1.45), (0.045, 0.13, 0.14), "wood"),
            ]
        )
    create_module("CSG_R2_PROP_craft_tool_board", PROP_COLLECTION, board, bevel=0.004)

    tabletop = [
        box((-11.52, 5.42, 1.17), (1.25, 0.42, 0.045), "leather", -0.08),
        box((-10.64, 5.20, 1.18), (0.58, 0.36, 0.055), "cinnabar", 0.12),
        box((-9.88, 5.23, 1.18), (0.88, 0.48, 0.045), "paper", -0.05),
        box((-9.12, 5.35, 1.20), (0.70, 0.20, 0.08), "wood"),
    ]
    for index, x in enumerate((-11.60, -11.20, -10.80, -10.40, -10.00)):
        tabletop.append(box((x, 6.60, 1.20), (0.30, 0.045, 0.045), "bronze", 0.15 * (index - 2)))
    for x, material in ((-9.55, "cinnabar"), (-9.18, "teal"), (-8.82, "bronze")):
        tabletop.append(cylinder((x, 6.45, 1.22), 0.14, 0.08, material, 24))
    create_module("CSG_R2_PROP_craft_tabletop_materials", PROP_COLLECTION, tabletop, bevel=0.004)

    puppet = [
        box((-10.45, 6.05, 1.23), (0.42, 0.62, 0.035), "leather", 0.08),
        cylinder((-10.43, 6.43, 1.25), 0.15, 0.04, "leather", 24),
        box((-10.78, 6.03, 1.24), (0.42, 0.09, 0.035), "cinnabar", -0.35),
        box((-10.10, 6.03, 1.24), (0.42, 0.09, 0.035), "cinnabar", 0.35),
        box((-10.66, 5.67, 1.24), (0.38, 0.08, 0.03), "leather", 0.55),
        box((-10.20, 5.67, 1.24), (0.38, 0.08, 0.03), "leather", -0.55),
        cylinder((-10.43, 6.08, 1.27), 0.055, 0.05, "bronze", 18),
    ]
    create_module("CSG_R2_PROP_craft_half_puppet", PROP_COLLECTION, puppet, bevel=0.003, mobile_exclude=True)


def build_character_ensemble():
    y_positions = (3.78, 4.99, 6.20, 7.41, 8.62)
    base = [
        box((9.82, 6.20, 0.24), (0.82, 6.42, 0.44), "stone"),
        box((9.75, 6.20, 0.49), (0.96, 6.54, 0.065), "bronze"),
        box((9.60, 6.20, 0.54), (0.34, 6.20, 0.032), "backlit"),
    ]
    create_module("CSG_R2_PROP_characters_theatre_base", PROP_COLLECTION, base, bevel=0.012)

    panels = []
    for y in y_positions:
        panels.extend(
            [
                box((10.04, y, 1.65), (0.11, 1.05, 2.30), "backlit"),
                box((9.98, y - 0.55, 1.65), (0.12, 0.055, 2.42), "wood"),
                box((9.98, y + 0.55, 1.65), (0.12, 0.055, 2.42), "wood"),
                box((9.98, y, 2.84), (0.12, 1.15, 0.065), "wood"),
                box((9.98, y, 0.48), (0.12, 1.15, 0.065), "wood"),
            ]
        )
    create_module("CSG_R2_PROP_characters_shadow_panels", PROP_COLLECTION, panels, bevel=0.005)

    footlights = []
    for index, y in enumerate(y_positions):
        footlights.extend(
            [
                cylinder((9.42, y, 0.62), 0.095, 0.08, "bronze", 20),
                box((9.40, y, 0.69), (0.26, 0.42, 0.035), "backlit"),
                box((9.38, y, 0.73), (0.18, 0.08 + (index % 2) * 0.06, 0.025), "cinnabar"),
            ]
        )
    create_module("CSG_R2_PROP_characters_footlights", PROP_COLLECTION, footlights, bevel=0.003, mobile_exclude=True)

    scales = (1.02, 0.98, 1.04, 0.98, 1.02)
    for index, (y, scale) in enumerate(zip(y_positions, scales), 1):
        root = bpy.data.objects.get(f"CSG_HERO_character_{index:02d}")
        if root is None:
            raise RuntimeError(f"Missing character Hero root {index:02d}")
        root.location = (9.86, y, 1.61)
        root.rotation_euler = (0.0, 0.0, math.pi / 2)
        root.scale = (scale, scale, scale)
        root["spatialPlacementVersion"] = VERSION


def build_heritage_ensemble():
    station = [
        box((9.48, 0.00, 0.30), (1.66, 2.15, 0.54), "stone"),
        box((9.48, 0.00, 0.60), (1.76, 2.25, 0.065), "bronze"),
        box((9.42, 0.00, 0.73), (1.40, 1.88, 0.20), "paper"),
        box((9.30, 0.00, 0.86), (1.18, 1.55, 0.045), "glass"),
    ]
    create_module("CSG_R2_PROP_heritage_archive_station", PROP_COLLECTION, station, bevel=0.010)

    cartridges = []
    for index, y in enumerate((-0.62, 0.00, 0.62)):
        cartridges.extend(
            [
                box((9.22, y, 1.18), (0.42, 0.40, 0.52), "wood"),
                box((8.99, y, 1.18), (0.035, 0.28, 0.36), "backlit"),
                box((8.96, y, 1.00), (0.025, 0.30, 0.035), "bronze"),
                cylinder((8.94, y, 1.30), 0.055, 0.035, "cinnabar" if index == 1 else "bronze", 18),
            ]
        )
    create_module("CSG_R2_PROP_heritage_oral_history_cartridges", PROP_COLLECTION, cartridges, bevel=0.004)

    samples = [
        box((9.05, -0.72, 0.92), (0.52, 0.28, 0.028), "leather", 0.10),
        box((9.05, 0.00, 0.92), (0.52, 0.28, 0.028), "paper", -0.08),
        box((9.05, 0.72, 0.92), (0.52, 0.28, 0.028), "cinnabar", 0.06),
        bar_between((9.05, -0.72, 0.95), (9.05, 0.72, 0.95), 0.025, 0.025, "teal"),
    ]
    create_module("CSG_R2_PROP_heritage_conservation_samples", PROP_COLLECTION, samples, bevel=0.002, mobile_exclude=True)


def build_ai_ensemble():
    monitors = []
    for y in (-7.10, -6.00, -4.90):
        monitors.extend(
            [
                box((10.96, y, 1.73), (0.12, 0.92, 1.06), "wood"),
                box((10.88, y, 1.73), (0.035, 0.78, 0.90), "teal"),
                box((10.94, y, 1.13), (0.10, 0.08, 0.52), "bronze"),
            ]
        )
    monitors.extend(
        [
            box((10.95, -6.00, 0.84), (0.14, 3.15, 0.14), "wood"),
            box((10.95, -6.00, 2.39), (0.14, 3.15, 0.10), "bronze"),
        ]
    )
    create_module("CSG_R2_PROP_ai_three_stage_monitor_rig", PROP_COLLECTION, monitors, bevel=0.006)

    glyphs = []
    for panel_index, y in enumerate((-7.10, -6.00, -4.90)):
        for row in range(4):
            width = 0.38 + 0.08 * ((row + panel_index) % 3)
            glyphs.append(box((10.84, y, 1.46 + row * 0.17), (0.018, width, 0.035), "backlit"))
        glyphs.append(box((10.83, y, 2.08), (0.016, 0.56, 0.08), "cinnabar" if panel_index == 2 else "paper"))
    create_module("CSG_R2_PROP_ai_interface_glyphs", PROP_COLLECTION, glyphs, bevel=0.002, mobile_exclude=True)

    output = [
        box((9.48, -6.00, 1.26), (0.62, 0.62, 0.12), "stone"),
        box((9.48, -6.00, 1.38), (0.50, 0.50, 0.14), "glass"),
        box((9.46, -6.00, 1.47), (0.32, 0.08, 0.22), "leather", math.pi / 4),
        box((9.43, -6.00, 1.53), (0.18, 0.035, 0.12), "cinnabar", -math.pi / 4),
        cylinder((9.38, -6.00, 1.58), 0.055, 0.04, "backlit", 18),
    ]
    create_module("CSG_R2_PROP_ai_output_specimen", PROP_COLLECTION, output, bevel=0.003)


def build_collisions():
    collision_specs = (
        ("COLLISION_R2_origin_document_vitrine", (-9.45, -6.00, 0.60), (1.78, 1.54, 1.20)),
        ("COLLISION_R2_characters_shadow_theatre", (9.82, 6.20, 1.45), (0.98, 6.62, 2.90)),
        ("COLLISION_R2_heritage_archive_station", (9.48, 0.00, 0.62), (1.82, 2.30, 1.24)),
    )
    for name, position, size in collision_specs:
        obj = create_module(
            name,
            COLLISION_COLLECTION,
            [box(position, size, "proxy")],
            bevel=0.0,
            runtime_asset="shell",
        )
        obj["collisionType"] = "box"
        obj["playerRadius"] = 0.45


def point_camera(camera, target):
    direction = Vector(target) - camera.location
    camera.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def update_qa_cameras():
    specs = {
        "QA_CAM_origin": ((-5.55, -6.00, 1.72), (-11.35, -6.00, 1.52), 30),
        "QA_CAM_regions": ((-5.55, 0.00, 1.72), (-10.75, 0.00, 1.38), 30),
        "QA_CAM_craft": ((-5.55, 6.00, 1.72), (-10.85, 6.00, 1.42), 30),
        "QA_CAM_characters": ((5.35, 6.20, 1.72), (9.80, 6.20, 1.55), 30),
        "QA_CAM_heritage": ((5.45, 0.00, 1.72), (10.15, 0.00, 1.45), 30),
        "QA_CAM_ai": ((5.45, -6.00, 1.72), (10.25, -6.00, 1.48), 30),
    }
    for name, (position, target, lens) in specs.items():
        camera = bpy.data.objects.get(name)
        if camera is None or camera.type != "CAMERA":
            raise RuntimeError(f"Missing QA camera: {name}")
        camera.location = position
        camera.data.lens = lens
        point_camera(camera, target)
        camera["spatialFramingVersion"] = VERSION


def main():
    require_scene_contract()
    removed = remove_previous_pass()
    build_entry_and_spatial_thresholds()
    build_origin_ensemble()
    build_regions_ensemble()
    build_craft_ensemble()
    build_character_ensemble()
    build_heritage_ensemble()
    build_ai_ensemble()
    build_collisions()
    update_qa_cameras()

    bpy.context.scene["compactGallerySpatialRefinement"] = VERSION
    bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath)
    report = {
        "version": VERSION,
        "removed": removed,
        "generated": sorted(
            obj.name
            for obj in bpy.data.objects
            if obj.get("spatialRefinementVersion") == VERSION
        ),
        "characterRoots": [f"CSG_HERO_character_{index:02d}" for index in range(1, 6)],
    }
    print("SPATIAL_REFINEMENT=" + json.dumps(report, ensure_ascii=False))


if __name__ == "__main__":
    main()
