"""Replace the compact gallery's greybox props with six museum-grade furniture sets.

The pass is intentionally scoped to ``CSG_40_Props`` and the six existing
furniture collision proxies.  It keeps the 24 content anchors, wall carriers,
Hero roots and architecture untouched.  Each zone is authored as two joined
meshes:

* ``*_base`` is a structurally complete, mobile-safe furniture silhouette;
* ``*_precision`` adds fasteners, feet, controls, tools and science materials
  on desktop only.

This split keeps the mobile material and triangle budgets intact while the
desktop model receives actual construction detail instead of bare cubes.  The
script is idempotent and may be tested on a copied ``.blend`` before promotion.

Example::

    blender -b cloud-shadow-compact-gallery-v1.blend \
      --python tools/compact_gallery/refine_science_furniture.py
"""

from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector


VERSION = "compact-science-furniture-r4"
LICENSE_ID = "self-authored-science-furniture-r4"
PREFIX = "CSG_R4_FURN_"
PROP_COLLECTION = "CSG_40_Props"
COLLISION_COLLECTION = "CSG_50_Collision"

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
    "proxy": "CSG_MAT_runtime_proxy",
    "blue": "CSG_MAT_science_blue_metal",
    "rubber": "CSG_MAT_science_rubber_floor",
}

COLLISION_LAYOUT = {
    "COLLISION_R2_origin_document_vitrine": ((-9.85, -6.0, 0.70), (1.90, 3.40, 1.40)),
    "COLLISION_regions_table": ((-9.90, 0.0, 0.55), (1.90, 4.00, 1.10)),
    "COLLISION_craft_bench": ((-9.90, 6.0, 0.55), (1.90, 4.20, 1.10)),
    "COLLISION_R2_characters_shadow_theatre": ((9.90, 6.0, 1.45), (1.25, 5.80, 2.90)),
    "COLLISION_R2_heritage_archive_station": ((9.80, 0.0, 0.60), (1.90, 3.80, 1.20)),
    "COLLISION_ai_console": ((9.90, -6.0, 0.65), (2.00, 4.20, 1.30)),
}


def parse_args():
    args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--no-save", action="store_true")
    return parser.parse_args(args)


def box(position, size, material, rotation=(0.0, 0.0, 0.0)):
    return {
        "kind": "box",
        "position": position,
        "size": size,
        "material": material,
        "rotation": rotation,
    }


def cylinder(position, radius, depth, material, segments=32, rotation=(0.0, 0.0, 0.0)):
    return {
        "kind": "cylinder",
        "position": position,
        "radius": radius,
        "depth": depth,
        "segments": segments,
        "material": material,
        "rotation": rotation,
    }


def cylinder_between(start, end, radius, material, segments=20, radius_end=None):
    return {
        "kind": "cylinder_between",
        "start": start,
        "end": end,
        "radius": radius,
        "radius_end": radius if radius_end is None else radius_end,
        "segments": segments,
        "material": material,
    }


def sphere(position, radius, material, segments=20, rings=12, scale=(1.0, 1.0, 1.0)):
    return {
        "kind": "sphere",
        "position": position,
        "radius": radius,
        "segments": segments,
        "rings": rings,
        "scale": scale,
        "material": material,
    }


def transform_for(position, scale, rotation=(0.0, 0.0, 0.0)):
    return (
        Matrix.Translation(Vector(position))
        @ Euler(rotation, "XYZ").to_matrix().to_4x4()
        @ Matrix.Diagonal(Vector((*scale, 1.0)))
    )


def add_part(bm, part):
    kind = part["kind"]
    if kind == "box":
        return bmesh.ops.create_cube(
            bm,
            size=1.0,
            matrix=transform_for(part["position"], part["size"], part.get("rotation", (0.0, 0.0, 0.0))),
        )
    if kind == "cylinder":
        return bmesh.ops.create_cone(
            bm,
            cap_ends=True,
            cap_tris=False,
            segments=int(part.get("segments", 32)),
            radius1=1.0,
            radius2=1.0,
            depth=1.0,
            matrix=transform_for(
                part["position"],
                (part["radius"], part["radius"], part["depth"]),
                part.get("rotation", (0.0, 0.0, 0.0)),
            ),
        )
    if kind == "cylinder_between":
        start = Vector(part["start"])
        end = Vector(part["end"])
        delta = end - start
        if delta.length <= 1e-6:
            raise ValueError(f"Zero-length furniture cylinder: {part}")
        orientation = delta.to_track_quat("Z", "Y").to_matrix().to_4x4()
        transform = (
            Matrix.Translation((start + end) / 2)
            @ orientation
            @ Matrix.Diagonal(Vector((part["radius"], part["radius"], delta.length, 1.0)))
        )
        return bmesh.ops.create_cone(
            bm,
            cap_ends=True,
            cap_tris=False,
            segments=int(part.get("segments", 20)),
            radius1=1.0,
            radius2=float(part.get("radius_end", part["radius"])) / float(part["radius"]),
            depth=1.0,
            matrix=transform,
        )
    if kind == "sphere":
        radius = float(part["radius"])
        scale = tuple(radius * value for value in part.get("scale", (1.0, 1.0, 1.0)))
        return bmesh.ops.create_uvsphere(
            bm,
            u_segments=int(part.get("segments", 20)),
            v_segments=int(part.get("rings", 12)),
            radius=1.0,
            matrix=transform_for(part["position"], scale),
        )
    raise ValueError(f"Unsupported furniture part {kind}")


def material_order(parts):
    ordered = []
    for part in parts:
        key = part["material"]
        if key not in ordered:
            ordered.append(key)
    return ordered, {key: index for index, key in enumerate(ordered)}


def create_uv(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    if not obj.data.uv_layers:
        obj.data.uv_layers.new(name="UVMap")
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(64), island_margin=0.008)
    bpy.ops.object.mode_set(mode="OBJECT")
    obj.select_set(False)


def create_module(name, parts, *, precision=False, bevel=0.008):
    if not parts:
        raise ValueError(f"Cannot create empty furniture module {name}")
    ordered_materials, material_indices = material_order(parts)
    bm = bmesh.new()
    for part in parts:
        result = add_part(bm, part)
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
    bpy.data.collections[PROP_COLLECTION].objects.link(obj)
    for key in ordered_materials:
        obj.data.materials.append(bpy.data.materials[MATERIAL_NAMES[key]])
    obj["licenseAssetId"] = LICENSE_ID
    obj["scienceFurnitureVersion"] = VERSION
    obj["furnitureLayer"] = "precision" if precision else "base"
    obj["runtimeAsset"] = "details"
    if precision:
        obj["runtimeProfile"] = "desktop"
        obj["mobileExclude"] = True
    if bevel:
        modifier = obj.modifiers.new("CSG furniture edge radii", "BEVEL")
        modifier.width = bevel
        modifier.segments = 3 if precision else 2
        modifier.limit_method = "ANGLE"
    create_uv(obj)
    return obj


def remove_greybox_props():
    collection = bpy.data.collections[PROP_COLLECTION]
    removed = []
    for obj in list(collection.all_objects):
        if not (
            obj.name.startswith(("CSG_PROP_", "CSG_R2_PROP_", PREFIX))
            or obj.get("scienceFurnitureVersion")
        ):
            continue
        removed.append(obj.name)
        data = obj.data if obj.type == "MESH" else None
        bpy.data.objects.remove(obj, do_unlink=True)
        if data and data.users == 0:
            bpy.data.meshes.remove(data)
    return removed


def origin_furniture():
    base = [
        box((-9.85, -6.0, 0.09), (1.82, 3.28, 0.18), "stone"),
        box((-10.22, -6.0, 0.43), (1.02, 2.92, 0.64), "wood"),
        box((-9.66, -6.0, 0.75), (1.55, 3.02, 0.10), "bronze"),
        box((-9.59, -6.0, 0.82), (1.45, 2.90, 0.08), "paper"),
        # Four actual glass walls and a lid, rather than a solid transparent cube.
        box((-8.91, -6.0, 1.12), (0.035, 2.84, 0.62), "glass"),
        box((-9.60, -7.40, 1.12), (1.38, 0.035, 0.62), "glass"),
        box((-9.60, -4.60, 1.12), (1.38, 0.035, 0.62), "glass"),
        box((-9.60, -6.0, 1.44), (1.38, 2.84, 0.035), "glass"),
        # Front bronze extrusion is a four-rail frame; a full bronze slab here
        # would hide the documents and incorrectly read as a blank cabinet.
        box((-8.95, -6.0, 0.80), (0.05, 2.96, 0.055), "bronze"),
        box((-8.95, -6.0, 1.44), (0.05, 2.96, 0.055), "bronze"),
        box((-8.95, -7.45, 1.12), (0.05, 0.055, 0.64), "bronze"),
        box((-8.95, -4.55, 1.12), (0.05, 0.055, 0.64), "bronze"),
        box((-9.58, -6.0, 1.48), (1.40, 3.00, 0.045), "bronze"),
    ]
    # Cabinet divisions and drawer faces are real construction, not a texture.
    for y in (-6.88, -6.0, -5.12):
        base.append(box((-9.69, y, 0.46), (0.045, 0.74, 0.22), "stone"))
        base.append(box((-9.66, y, 0.46), (0.035, 0.62, 0.16), "wood"))
    create_module(f"{PREFIX}origin_archive_vitrine_base", base, bevel=0.012)

    precision = []
    for y in (-6.88, -6.0, -5.12):
        precision.append(cylinder_between((-9.63, y - 0.18, 0.47), (-9.63, y + 0.18, 0.47), 0.018, "bronze", 16))
    for y in (-7.34, -4.66):
        for z in (0.86, 1.39):
            precision.append(cylinder((-8.88, y, z), 0.026, 0.035, "bronze", 16, (0.0, math.pi / 2, 0.0)))
    for y in (-7.30, -4.70):
        for x in (-10.55, -9.12):
            precision.append(cylinder((x, y, 0.035), 0.075, 0.06, "rubber", 24))
    precision.extend(
        [
            box((-9.54, -6.28, 0.885), (0.78, 0.98, 0.035), "blue", (0.0, 0.0, math.radians(-4))),
            box((-9.47, -6.22, 0.915), (0.58, 0.70, 0.025), "paper", (0.0, 0.0, math.radians(-4))),
            box((-9.45, -5.58, 0.91), (0.54, 0.38, 0.035), "cinnabar", (0.0, 0.0, math.radians(7))),
            box((-10.58, -6.0, 0.37), (0.08, 2.55, 0.34), "blue"),
        ]
    )
    for y in (-6.72, -6.48, -6.24, -6.0, -5.76, -5.52, -5.28):
        precision.append(box((-10.64, y, 0.38), (0.035, 0.13, 0.035), "teal"))
    create_module(f"{PREFIX}origin_archive_vitrine_precision", precision, precision=True, bevel=0.004)


def regions_furniture():
    base = [
        box((-9.90, 0.0, 0.09), (1.82, 3.92, 0.18), "stone"),
        box((-10.20, 0.0, 0.43), (0.86, 2.85, 0.68), "wood"),
        box((-9.75, 0.0, 0.76), (1.58, 3.72, 0.13), "bronze"),
        box((-9.67, 0.0, 0.84), (1.42, 3.56, 0.07), "glass"),
        box((-9.61, 0.0, 0.88), (1.26, 3.34, 0.035), "paper"),
        box((-9.52, -1.64, 0.93), (1.02, 0.28, 0.12), "teal"),
        box((-9.52, 1.64, 0.93), (1.02, 0.28, 0.12), "teal"),
    ]
    for y in (-1.18, 0.0, 1.18):
        base.append(box((-9.56, y, 0.91), (1.02, 0.045, 0.035), "bronze"))
    for x in (-10.16, -9.76):
        base.append(box((x, 0.0, 0.92), (0.035, 3.15, 0.035), "bronze"))
    create_module(f"{PREFIX}regions_map_table_base", base, bevel=0.014)

    precision = []
    for y in (-1.60, 1.60):
        precision.extend(
            [
                box((-10.63, y, 0.45), (0.08, 0.54, 0.50), "blue"),
                cylinder((-9.25, y, 0.99), 0.10, 0.07, "blue", 32),
                cylinder((-9.25, y, 1.035), 0.047, 0.018, "teal", 24),
            ]
        )
    for y in (-1.30, -0.87, -0.43, 0.0, 0.43, 0.87, 1.30):
        height = 0.045 + 0.045 * (1.0 - abs(y) / 1.4)
        precision.append(cylinder((-9.48, y, 0.95 + height / 2), 0.14, height, "blue", 32))
        precision.append(sphere((-9.43, y, 1.02 + height), 0.045, "teal", 16, 8))
    route = [(-9.34, -1.20, 1.01), (-9.26, -0.58, 1.05), (-9.38, 0.06, 1.03), (-9.28, 0.72, 1.06), (-9.35, 1.30, 1.02)]
    for start, end in zip(route, route[1:]):
        precision.append(cylinder_between(start, end, 0.018, "cinnabar", 12))
    for x in (-10.55, -9.28):
        for y in (-1.78, 1.78):
            precision.append(cylinder((x, y, 0.035), 0.08, 0.06, "rubber", 24))
    create_module(f"{PREFIX}regions_map_table_precision", precision, precision=True, bevel=0.004)


def craft_furniture():
    base = [
        box((-9.90, 6.0, 0.08), (1.82, 4.12, 0.16), "stone"),
        box((-9.87, 6.0, 0.82), (1.72, 4.04, 0.18), "wood"),
        box((-10.43, 6.0, 1.54), (0.12, 3.72, 1.28), "wood"),
        box((-10.34, 6.0, 1.54), (0.045, 3.56, 1.12), "paper"),
        box((-9.48, 4.26, 0.43), (0.58, 0.46, 0.58), "wood"),
        box((-9.48, 7.74, 0.43), (0.58, 0.46, 0.58), "wood"),
        box((-10.26, 6.0, 0.39), (0.18, 3.38, 0.58), "bronze"),
        box((-9.93, 6.0, 0.34), (0.62, 3.26, 0.10), "wood"),
    ]
    for y in (4.36, 5.45, 6.55, 7.64):
        base.append(box((-9.37, y, 0.50), (0.035, 0.78, 0.26), "stone"))
        base.append(cylinder_between((-9.33, y - 0.19, 0.51), (-9.33, y + 0.19, 0.51), 0.016, "bronze", 16))
    create_module(f"{PREFIX}craft_workbench_base", base, bevel=0.012)

    precision = []
    # Peg-board fixings and sockets.
    for y in (4.55, 5.03, 5.51, 5.99, 6.47, 6.95, 7.43):
        for z in (1.16, 1.48, 1.80):
            precision.append(cylinder((-10.27, y, z), 0.026, 0.035, "blue", 16, (0.0, math.pi / 2, 0.0)))
    # Six genuinely shaped hand tools with handles, shafts and tips.
    for index, y in enumerate((4.72, 5.18, 5.64, 6.10, 6.56, 7.02)):
        z = 1.20 + 0.14 * (index % 3)
        precision.append(cylinder_between((-10.20, y, z), (-10.20, y + 0.28, z + 0.34), 0.035, "wood", 20))
        precision.append(cylinder_between((-10.20, y + 0.28, z + 0.34), (-10.20, y + 0.39, z + 0.48), 0.018, "blue", 16, 0.006))
    precision.extend(
        [
            box((-9.68, 5.22, 0.95), (0.68, 0.86, 0.10), "blue"),
            box((-9.67, 6.44, 0.95), (0.68, 0.86, 0.10), "rubber"),
            cylinder((-9.27, 7.38, 0.98), 0.16, 0.08, "blue", 32),
            cylinder((-9.27, 7.38, 1.035), 0.07, 0.03, "cinnabar", 24),
            cylinder_between((-10.18, 4.40, 0.94), (-9.48, 4.40, 1.60), 0.025, "bronze", 16),
            cylinder_between((-9.48, 4.40, 1.60), (-9.20, 4.40, 1.48), 0.025, "bronze", 16),
            cylinder((-9.14, 4.40, 1.43), 0.12, 0.18, "blue", 24, (0.0, math.pi / 2, 0.0)),
            cylinder((-9.04, 4.40, 1.43), 0.09, 0.025, "backlit", 24, (0.0, math.pi / 2, 0.0)),
        ]
    )
    for x in (-10.57, -9.24):
        for y in (4.12, 7.88):
            precision.append(cylinder((x, y, 0.035), 0.08, 0.06, "rubber", 24))
    create_module(f"{PREFIX}craft_workbench_precision", precision, precision=True, bevel=0.004)


def characters_furniture():
    base = [
        box((9.90, 6.0, 0.12), (1.18, 5.70, 0.24), "stone"),
        box((9.90, 6.0, 0.34), (1.08, 5.54, 0.20), "wood"),
        box((10.28, 6.0, 1.56), (0.18, 5.42, 2.42), "wood"),
        box((10.16, 6.0, 1.58), (0.05, 5.24, 2.22), "paper"),
        box((9.80, 6.0, 2.80), (0.80, 5.62, 0.16), "bronze"),
        box((9.72, 6.0, 0.53), (0.82, 5.30, 0.15), "bronze"),
    ]
    for y in (3.32, 4.66, 6.0, 7.34, 8.68):
        base.append(box((9.77, y, 1.58), (0.18, 0.10, 2.36), "bronze"))
        base.append(box((9.65, y, 1.58), (0.055, 0.035, 2.18), "teal"))
    create_module(f"{PREFIX}characters_shadow_theatre_base", base, bevel=0.010)

    precision = []
    for y in (3.48, 4.32, 5.16, 6.0, 6.84, 7.68, 8.52):
        precision.extend(
            [
                cylinder((9.39, y, 0.61), 0.105, 0.20, "blue", 32, (0.0, math.pi / 2, 0.0)),
                cylinder((9.28, y, 0.61), 0.078, 0.025, "backlit", 24, (0.0, math.pi / 2, 0.0)),
                cylinder_between((10.38, y, 2.72), (9.72, y, 2.72), 0.018, "bronze", 16),
            ]
        )
    for y in (3.30, 8.70):
        for z in (0.42, 2.70):
            precision.append(box((10.39, y, z), (0.12, 0.18, 0.12), "blue"))
    for y in (3.22, 8.78):
        precision.append(box((9.90, y, 0.025), (0.82, 0.20, 0.05), "rubber"))
    create_module(f"{PREFIX}characters_shadow_theatre_precision", precision, precision=True, bevel=0.004)


def heritage_furniture():
    base = [
        box((9.80, 0.0, 0.09), (1.82, 3.72, 0.18), "stone"),
        box((10.15, 0.0, 0.46), (1.02, 3.42, 0.66), "wood"),
        box((9.62, 0.0, 0.80), (1.52, 3.54, 0.12), "bronze"),
        box((9.54, 0.0, 0.87), (1.35, 3.34, 0.065), "paper", (0.0, math.radians(-7), 0.0)),
        box((10.54, -1.16, 1.42), (0.10, 0.82, 1.42), "wood"),
        box((10.47, -1.16, 1.42), (0.04, 0.70, 1.26), "backlit"),
        box((10.54, 1.16, 1.42), (0.10, 0.82, 1.42), "wood"),
        box((10.47, 1.16, 1.42), (0.04, 0.70, 1.26), "backlit"),
    ]
    for y in (-1.28, -0.43, 0.43, 1.28):
        base.append(box((9.58, y, 0.94), (1.08, 0.035, 0.035), "bronze"))
    create_module(f"{PREFIX}heritage_oral_archive_base", base, bevel=0.012)

    precision = []
    for y in (-1.36, -0.91, -0.46, 0.46, 0.91, 1.36):
        precision.extend(
            [
                box((10.67, y, 0.47), (0.06, 0.30, 0.22), "blue"),
                cylinder((9.18, y, 0.98), 0.09, 0.07, "blue", 32),
                cylinder((9.18, y, 1.025), 0.038, 0.020, "teal", 20),
            ]
        )
    # Two listening handsets with cradles and coiled-cable suggestion.
    for y in (-0.62, 0.62):
        precision.extend(
            [
                cylinder_between((9.28, y - 0.18, 1.07), (9.28, y + 0.18, 1.07), 0.045, "leather", 24),
                sphere((9.28, y - 0.22, 1.07), 0.07, "blue", 20, 10, (0.75, 1.0, 1.0)),
                sphere((9.28, y + 0.22, 1.07), 0.07, "blue", 20, 10, (0.75, 1.0, 1.0)),
                cylinder_between((9.36, y, 0.94), (9.36, y, 1.18), 0.018, "bronze", 16),
            ]
        )
    for x in (9.04, 10.55):
        for y in (-1.68, 1.68):
            precision.append(cylinder((x, y, 0.035), 0.075, 0.06, "rubber", 24))
    create_module(f"{PREFIX}heritage_oral_archive_precision", precision, precision=True, bevel=0.004)


def ai_furniture():
    base = [
        box((9.90, -6.0, 0.09), (1.92, 4.10, 0.18), "stone"),
        box((10.24, -6.0, 0.49), (1.12, 3.76, 0.70), "wood"),
        box((9.64, -6.0, 0.87), (1.62, 3.90, 0.13), "bronze"),
        box((9.53, -6.0, 0.95), (1.40, 3.66, 0.07), "glass", (0.0, math.radians(-9), 0.0)),
        box((9.45, -6.0, 0.99), (1.18, 3.38, 0.035), "teal", (0.0, math.radians(-9), 0.0)),
    ]
    for y in (-7.35, -6.0, -4.65):
        base.extend(
            [
                cylinder_between((10.42, y, 0.88), (10.42, y, 1.46), 0.035, "bronze", 20),
                box((10.30, y, 1.58), (0.12, 0.92, 0.70), "wood", (0.0, math.radians(-8), 0.0)),
                box((10.22, y, 1.58), (0.04, 0.76, 0.54), "backlit", (0.0, math.radians(-8), 0.0)),
            ]
        )
    create_module(f"{PREFIX}ai_cocreation_console_base", base, bevel=0.012)

    precision = [
        box((10.73, -6.0, 0.49), (0.09, 3.42, 0.50), "blue"),
        box((9.28, -6.0, 1.025), (0.16, 3.18, 0.10), "blue", (0.0, math.radians(-9), 0.0)),
        box((9.19, -6.0, 1.05), (0.035, 2.88, 0.035), "teal", (0.0, math.radians(-9), 0.0)),
    ]
    for y in (-7.52, -7.26, -7.00, -6.74, -6.48, -6.22, -5.96, -5.70, -5.44, -5.18, -4.92, -4.66):
        precision.append(box((10.80, y, 0.50), (0.035, 0.12, 0.055), "rubber"))
    for y in (-7.48, -6.0, -4.52):
        precision.extend(
            [
                cylinder((9.14, y, 1.10), 0.11, 0.065, "blue", 32, (0.0, math.pi / 2, 0.0)),
                cylinder((9.10, y, 1.10), 0.045, 0.018, "teal", 24, (0.0, math.pi / 2, 0.0)),
            ]
        )
    # Keyboard rows are individually modelled but live in one joined precision mesh.
    for row, x in enumerate((9.28, 9.34, 9.40)):
        for index in range(8):
            y = -6.72 + index * 0.205
            precision.append(box((x, y, 1.10 + row * 0.018), (0.11, 0.14, 0.035), "blue", (0.0, math.radians(-9), 0.0)))
    for x in (9.08, 10.72):
        for y in (-7.85, -4.15):
            precision.append(cylinder((x, y, 0.035), 0.08, 0.06, "rubber", 24))
    create_module(f"{PREFIX}ai_cocreation_console_precision", precision, precision=True, bevel=0.003)


def rebuild_collision_mesh(obj, center, size):
    old_mesh = obj.data if obj.type == "MESH" else None
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0, matrix=transform_for(center, size))
    mesh = bpy.data.meshes.new(f"{obj.name}_Mesh_R4")
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(bpy.data.materials[MATERIAL_NAMES["proxy"]])
    obj.data = mesh
    obj.location = (0.0, 0.0, 0.0)
    obj.rotation_euler = (0.0, 0.0, 0.0)
    obj.scale = (1.0, 1.0, 1.0)
    obj.hide_render = True
    obj.display_type = "WIRE"
    obj["furnitureCollisionVersion"] = VERSION
    if old_mesh and old_mesh.users == 0:
        bpy.data.meshes.remove(old_mesh)


def update_collisions():
    updated = []
    for name, (center, size) in COLLISION_LAYOUT.items():
        obj = bpy.data.objects.get(name)
        if obj is None:
            raise RuntimeError(f"Missing existing furniture collision proxy {name}")
        rebuild_collision_mesh(obj, center, size)
        updated.append(name)
    return updated


def validate_contract():
    if not bpy.data.filepath:
        raise RuntimeError("Furniture refinement requires a saved compact-gallery source")
    for name in (PROP_COLLECTION, COLLISION_COLLECTION):
        if bpy.data.collections.get(name) is None:
            raise RuntimeError(f"Missing canonical collection {name}")
    missing_materials = [name for name in MATERIAL_NAMES.values() if bpy.data.materials.get(name) is None]
    if missing_materials:
        raise RuntimeError(
            "Furniture pass requires the canonical palette and installed science materials. "
            f"Missing: {missing_materials}"
        )
    license_manifest = Path(bpy.data.filepath).resolve().parent / "asset-licenses.json"
    if not license_manifest.exists() or LICENSE_ID not in license_manifest.read_text(encoding="utf-8"):
        raise RuntimeError(f"Missing furniture license record {LICENSE_ID} in {license_manifest}")


def validate_created(objects):
    if len(objects) != 12:
        raise RuntimeError(f"Expected 12 joined furniture meshes, found {len(objects)}")
    for obj in objects:
        if obj.type != "MESH" or not obj.data.polygons:
            raise RuntimeError(f"Invalid furniture mesh {obj.name}")
        if not obj.data.uv_layers:
            raise RuntimeError(f"Furniture mesh lacks UVs: {obj.name}")
        if any(abs(float(value) - 1.0) > 1e-5 for value in obj.scale):
            raise RuntimeError(f"Furniture mesh has unapplied scale: {obj.name}")
        if obj.name.endswith("_precision") and str(obj.get("runtimeProfile")) != "desktop":
            raise RuntimeError(f"Precision furniture must be desktop-only: {obj.name}")


def main():
    args = parse_args()
    validate_contract()
    removed = remove_greybox_props()
    origin_furniture()
    regions_furniture()
    craft_furniture()
    characters_furniture()
    heritage_furniture()
    ai_furniture()
    collisions = update_collisions()

    created = sorted(
        (obj for obj in bpy.data.objects if obj.get("scienceFurnitureVersion") == VERSION),
        key=lambda obj: obj.name,
    )
    validate_created(created)
    scene = bpy.context.scene
    scene["scienceFurnitureVersion"] = VERSION
    scene["scienceFurnitureZones"] = 6
    scene["scienceFurnitureClearance"] = 5.95
    if not args.no_save:
        bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath)

    report = {
        "version": VERSION,
        "source": str(Path(bpy.data.filepath).resolve()),
        "removedGreyboxProps": removed,
        "created": [obj.name for obj in created],
        "baseMeshes": sum(obj.get("furnitureLayer") == "base" for obj in created),
        "desktopPrecisionMeshes": sum(obj.get("furnitureLayer") == "precision" for obj in created),
        "updatedCollisions": collisions,
        "minimumCentralClearance": 5.95,
        "saved": not args.no_save,
    }
    print("CSG_SCIENCE_FURNITURE=" + json.dumps(report, ensure_ascii=False))


if __name__ == "__main__":
    main()
