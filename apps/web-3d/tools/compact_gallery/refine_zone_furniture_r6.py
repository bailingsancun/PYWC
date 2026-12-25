"""Rebuild the five non-Origin gallery furniture sets for R6.

The R4 science-furniture pass solved the greybox problem, but its large teal
surfaces, thick box frames and repeated button language still read as an
interactive-science centre rather than a contemporary shadow-puppet museum.
Origin already has a dedicated R6 archival vitrine, so this pass leaves it
untouched and gives the other five zones a related, quieter construction
language:

* inset honed-stone toes and narrow shadow reveals;
* deep-walnut carcasses assembled from rails, stiles and drawer fronts;
* thin aged-bronze trims and warm paper interpretation surfaces;
* low-reflection glass only where a protective or touch surface is useful;
* teal emission reduced to small status indicators rather than furniture mass.

Each zone remains two joined meshes.  The base mesh is mobile-safe and carries
the complete silhouette; the desktop-only precision mesh adds pulls, fixings,
tools, handsets, controls and levelling hardware.  The operation is idempotent,
preserves all 24 semantic anchors and updates only the five matching collision
proxies.  It is intended to run after ``refine_origin_vitrine_r6.py`` against a
copied R6 stage before promotion.

Example::

    blender -b cloud-shadow-compact-gallery-v1-r6-stage.blend \
      --python tools/compact_gallery/refine_zone_furniture_r6.py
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


VERSION = "compact-zone-furniture-r6"
LICENSE_ID = "self-authored-zone-furniture-r6"
PREFIX = "CSG_R6_ZONEFURN_"
R4_ZONE_PREFIXES = tuple(
    f"CSG_R4_FURN_{zone}_" for zone in ("regions", "craft", "characters", "heritage", "ai")
)
ORIGIN_PREFIX = "CSG_R6_ORIGIN_"
PROP_COLLECTION = "CSG_40_Props"
CARRIER_COLLECTION = "CSG_20_Exhibit_Carriers"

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
    "blue": "CSG_MAT_science_blue_metal",
    "rubber": "CSG_MAT_science_rubber_floor",
    "proxy": "CSG_MAT_runtime_proxy",
}

COLLISION_LAYOUT = {
    "COLLISION_regions_table": ((-9.90, 0.0, 0.51), (1.86, 4.02, 1.02)),
    "COLLISION_craft_bench": ((-9.90, 6.0, 0.88), (1.92, 4.18, 1.76)),
    "COLLISION_R2_characters_shadow_theatre": ((9.92, 6.0, 1.43), (1.34, 5.78, 2.86)),
    "COLLISION_R2_heritage_archive_station": ((9.82, 0.0, 0.76), (1.94, 3.84, 1.52)),
    "COLLISION_ai_console": ((9.88, -6.0, 0.79), (2.02, 4.18, 1.58)),
}


def parse_args():
    raw = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--no-save", action="store_true")
    return parser.parse_args(raw)


def box(position, size, material, rotation=(0.0, 0.0, 0.0)):
    return {
        "kind": "box",
        "position": tuple(position),
        "size": tuple(size),
        "material": material,
        "rotation": tuple(rotation),
    }


def cylinder(position, radius, depth, material, segments=24, rotation=(0.0, 0.0, 0.0)):
    return {
        "kind": "cylinder",
        "position": tuple(position),
        "radius": radius,
        "depth": depth,
        "segments": segments,
        "material": material,
        "rotation": tuple(rotation),
    }


def cylinder_between(start, end, radius, material, segments=16, radius_end=None):
    return {
        "kind": "cylinder_between",
        "start": tuple(start),
        "end": tuple(end),
        "radius": radius,
        "radius_end": radius if radius_end is None else radius_end,
        "segments": segments,
        "material": material,
    }


def sphere(position, radius, material, segments=18, rings=10, scale=(1.0, 1.0, 1.0)):
    return {
        "kind": "sphere",
        "position": tuple(position),
        "radius": radius,
        "segments": segments,
        "rings": rings,
        "scale": tuple(scale),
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
            segments=int(part.get("segments", 24)),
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
            raise ValueError(f"Zero-length cylinder: {part}")
        radius = float(part["radius"])
        transform = (
            Matrix.Translation((start + end) / 2)
            @ delta.to_track_quat("Z", "Y").to_matrix().to_4x4()
            @ Matrix.Diagonal(Vector((radius, radius, delta.length, 1.0)))
        )
        return bmesh.ops.create_cone(
            bm,
            cap_ends=True,
            cap_tris=False,
            segments=int(part.get("segments", 16)),
            radius1=1.0,
            radius2=float(part.get("radius_end", radius)) / radius,
            depth=1.0,
            matrix=transform,
        )
    if kind == "sphere":
        radius = float(part["radius"])
        return bmesh.ops.create_uvsphere(
            bm,
            u_segments=int(part.get("segments", 18)),
            v_segments=int(part.get("rings", 10)),
            radius=1.0,
            matrix=transform_for(
                part["position"],
                tuple(radius * value for value in part.get("scale", (1.0, 1.0, 1.0))),
            ),
        )
    raise ValueError(f"Unsupported furniture part: {kind}")


def create_uv(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    obj.data.uv_layers.new(name="UVMap")
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(64), island_margin=0.008)
    bpy.ops.object.mode_set(mode="OBJECT")
    obj.select_set(False)


def create_module(name, parts, *, zone, precision=False, bevel=0.008):
    material_keys = []
    for part in parts:
        if part["material"] not in material_keys:
            material_keys.append(part["material"])
    material_indices = {key: index for index, key in enumerate(material_keys)}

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
    for key in material_keys:
        obj.data.materials.append(bpy.data.materials[MATERIAL_NAMES[key]])
    obj["licenseAssetId"] = LICENSE_ID
    obj["zoneFurnitureVersion"] = VERSION
    obj["zoneFurnitureZone"] = zone
    obj["furnitureLayer"] = "precision" if precision else "base"
    obj["runtimeAsset"] = "details"
    if precision:
        obj["runtimeProfile"] = "desktop"
        obj["mobileExclude"] = True
    modifier = obj.modifiers.new("R6 authored furniture radii", "BEVEL")
    modifier.width = bevel
    modifier.segments = 3 if precision else 2
    modifier.limit_method = "ANGLE"
    create_uv(obj)
    return obj


def remove_superseded():
    removed = []
    collection = bpy.data.collections[PROP_COLLECTION]
    for obj in list(collection.all_objects):
        if not (obj.name.startswith((PREFIX, *R4_ZONE_PREFIXES)) or obj.get("zoneFurnitureVersion") == VERSION):
            continue
        removed.append(obj.name)
        data = obj.data if obj.type == "MESH" else None
        bpy.data.objects.remove(obj, do_unlink=True)
        if data and data.users == 0:
            bpy.data.meshes.remove(data)
    return sorted(removed)


def retire_static_content_carriers():
    """Archive the authored placeholder boards now replaced by live content.

    The web client creates one physical carrier from each of the 24 semantic
    anchors, including its local offline fallback.  Exporting the older Blender
    frames as well puts two boards at the same anchor and produces the stacked
    cyan/red/black rectangles visible in the R5/R6 browser captures.  Keep the
    source meshes for provenance, but exclude them from both fixed-camera
    renders and runtime GLBs so there is exactly one visual carrier per slot.
    """

    collection = bpy.data.collections.get(CARRIER_COLLECTION)
    if collection is None:
        raise RuntimeError(f"Missing canonical collection: {CARRIER_COLLECTION}")

    carrier_objects = list(collection.all_objects)
    retired = []
    for obj in carrier_objects:
        obj["runtimeExclude"] = True
        obj["retiredBy"] = VERSION
        obj["replacement"] = "backend-driven dynamic exhibit carrier"
        obj.hide_render = True
        obj.hide_viewport = True
        retired.append(obj.name)
    if len(retired) != 48:
        raise RuntimeError(f"Expected 48 legacy carrier meshes, found {len(retired)}")
    return sorted(retired)


def build_regions():
    incline = math.radians(5.0)
    base = [
        # Floating universal toe and shadow reveal.
        box((-10.03, 0.0, 0.055), (1.56, 3.82, 0.11), "stone"),
        box((-9.98, 0.0, 0.132), (1.70, 3.96, 0.044), "stone"),
        # Four timber supports and a low stretcher leave the cabinet visually light.
        box((-10.34, -1.55, 0.405), (0.42, 0.34, 0.55), "wood"),
        box((-10.34, 1.55, 0.405), (0.42, 0.34, 0.55), "wood"),
        box((-9.49, -1.55, 0.405), (0.24, 0.34, 0.55), "wood"),
        box((-9.49, 1.55, 0.405), (0.24, 0.34, 0.55), "wood"),
        box((-10.22, 0.0, 0.245), (0.22, 2.82, 0.18), "wood"),
        box((-9.48, 0.0, 0.590), (0.10, 3.10, 0.12), "wood"),
        # A thin framed map deck replaces the R4 cyan perimeter mass.
        box((-9.90, 0.0, 0.715), (1.76, 3.98, 0.105), "bronze"),
        box((-9.88, 0.0, 0.775), (1.64, 3.84, 0.055), "stone"),
        box((-9.84, 0.0, 0.845), (1.48, 3.66, 0.042), "paper", (0.0, incline, 0.0)),
        box((-9.83, 0.0, 0.878), (1.42, 3.60, 0.018), "glass", (0.0, incline, 0.0)),
        # Edge rails read as construction and protect the map surface.
        box((-9.10, 0.0, 0.824), (0.045, 3.82, 0.075), "bronze", (0.0, incline, 0.0)),
        box((-10.57, 0.0, 0.951), (0.045, 3.82, 0.075), "bronze", (0.0, incline, 0.0)),
        box((-9.83, -1.86, 0.884), (1.47, 0.045, 0.075), "bronze", (0.0, incline, 0.0)),
        box((-9.83, 1.86, 0.884), (1.47, 0.045, 0.075), "bronze", (0.0, incline, 0.0)),
    ]
    create_module(f"{PREFIX}regions_cartography_table_base", base, zone="regions", bevel=0.009)

    precision = []
    # Three recessed archive drawers and real pulls on the visitor elevation.
    for y in (-1.16, 0.0, 1.16):
        precision.extend(
            [
                box((-9.345, y, 0.410), (0.035, 0.88, 0.30), "wood"),
                cylinder_between((-9.315, y - 0.17, 0.410), (-9.315, y + 0.17, 0.410), 0.012, "bronze", 16),
                cylinder((-9.328, y - 0.17, 0.410), 0.021, 0.026, "bronze", 16, (0.0, math.pi / 2, 0.0)),
                cylinder((-9.328, y + 0.17, 0.410), 0.021, 0.026, "bronze", 16, (0.0, math.pi / 2, 0.0)),
            ]
        )
    # Fine map grid and a restrained cinnabar route sit below the glass.
    for y in (-1.32, -0.66, 0.0, 0.66, 1.32):
        precision.append(box((-9.82, y, 0.902), (1.20, 0.012, 0.010), "bronze", (0.0, incline, 0.0)))
    for x in (-10.20, -9.82, -9.44):
        precision.append(box((x, 0.0, 0.902), (0.012, 3.06, 0.010), "bronze", (0.0, incline, 0.0)))
    route = [
        (-10.18, -1.36, 0.925),
        (-9.92, -0.78, 0.905),
        (-10.02, -0.12, 0.915),
        (-9.56, 0.54, 0.875),
        (-9.70, 1.28, 0.888),
    ]
    for start, end in zip(route, route[1:]):
        precision.append(cylinder_between(start, end, 0.012, "cinnabar", 12))
    for point in route:
        precision.append(cylinder(point, 0.034, 0.020, "cinnabar", 18))
    # Corner retainers, levelling feet and one small active-location indicator.
    for x in (-10.55, -9.25):
        for y in (-1.72, 1.72):
            precision.append(cylinder((x, y, 0.032), 0.046, 0.064, "rubber", 20))
    precision.extend(
        [
            box((-9.26, -1.67, 0.928), (0.16, 0.22, 0.022), "bronze", (0.0, incline, 0.0)),
            cylinder((-9.24, -1.67, 0.953), 0.022, 0.018, "teal", 18),
        ]
    )
    create_module(
        f"{PREFIX}regions_cartography_table_precision",
        precision,
        zone="regions",
        precision=True,
        bevel=0.003,
    )


def build_craft():
    base = [
        box((-10.00, 6.0, 0.055), (1.62, 4.02, 0.11), "stone"),
        box((-9.96, 6.0, 0.132), (1.76, 4.16, 0.044), "stone"),
        # Four proper legs and lower shelf replace the solid black slab.
        box((-10.48, 4.32, 0.430), (0.16, 0.18, 0.62), "wood"),
        box((-10.48, 7.68, 0.430), (0.16, 0.18, 0.62), "wood"),
        box((-9.38, 4.32, 0.430), (0.16, 0.18, 0.62), "wood"),
        box((-9.38, 7.68, 0.430), (0.16, 0.18, 0.62), "wood"),
        box((-9.94, 6.0, 0.235), (1.18, 3.20, 0.12), "wood"),
        box((-9.92, 6.0, 0.795), (1.82, 4.08, 0.16), "wood"),
        box((-9.86, 6.0, 0.900), (1.66, 3.94, 0.075), "stone"),
        # Pegboard is a framed interpretation plane, not a full-height cabinet.
        box((-10.49, 6.0, 1.535), (0.10, 3.70, 1.20), "wood"),
        box((-10.425, 6.0, 1.535), (0.036, 3.50, 1.02), "paper"),
        box((-10.39, 4.28, 1.535), (0.030, 0.055, 1.08), "bronze"),
        box((-10.39, 7.72, 1.535), (0.030, 0.055, 1.08), "bronze"),
        box((-10.39, 6.0, 1.020), (0.030, 3.48, 0.055), "bronze"),
        box((-10.39, 6.0, 2.050), (0.030, 3.48, 0.055), "bronze"),
        # A four-bay drawer rail gives the front a believable workshop rhythm.
        box((-9.325, 6.0, 0.565), (0.12, 3.64, 0.42), "wood"),
    ]
    for y in (4.58, 5.52, 6.48, 7.42):
        base.append(box((-9.250, y, 0.565), (0.035, 0.76, 0.31), "wood"))
    create_module(f"{PREFIX}craft_conservation_bench_base", base, zone="craft", bevel=0.009)

    precision = []
    # Drawer reveals and pulls.
    for y in (4.58, 5.52, 6.48, 7.42):
        precision.extend(
            [
                box((-9.225, y, 0.565), (0.012, 0.66, 0.22), "stone"),
                cylinder_between((-9.205, y - 0.17, 0.565), (-9.205, y + 0.17, 0.565), 0.012, "bronze", 16),
            ]
        )
    # Peg holes remain small and quiet; varied tools have handles, ferrules and tips.
    for y in (4.62, 5.12, 5.62, 6.12, 6.62, 7.12, 7.62):
        for z in (1.20, 1.52, 1.84):
            precision.append(cylinder((-10.385, y, z), 0.018, 0.020, "blue", 14, (0.0, math.pi / 2, 0.0)))
    tool_specs = (
        (4.72, 1.17, 0.22, 0.34),
        (5.24, 1.36, 0.18, 0.42),
        (5.82, 1.18, 0.28, 0.48),
        (6.48, 1.32, 0.22, 0.37),
        (7.05, 1.18, 0.30, 0.44),
        (7.52, 1.35, 0.18, 0.34),
    )
    for index, (y, z, dy, dz) in enumerate(tool_specs):
        handle_start = (-10.33, y, z)
        handle_end = (-10.33, y + dy, z + dz * 0.55)
        tip_end = (-10.33, y + dy * 1.35, z + dz)
        precision.append(cylinder_between(handle_start, handle_end, 0.031, "wood", 18, 0.026))
        precision.append(cylinder_between(handle_end, tip_end, 0.014, "bronze" if index % 2 else "blue", 14, 0.005))
        precision.append(cylinder(handle_end, 0.036, 0.022, "bronze", 16, (0.0, math.pi / 2, 0.0)))
    # Pliers, two work mats and an actual screw clamp supply close-view precision.
    precision.extend(
        [
            cylinder_between((-10.30, 4.48, 1.20), (-10.30, 4.68, 1.50), 0.022, "wood", 16),
            cylinder_between((-10.30, 4.86, 1.20), (-10.30, 4.68, 1.50), 0.022, "wood", 16),
            cylinder_between((-10.30, 4.68, 1.50), (-10.30, 4.60, 1.69), 0.010, "blue", 12),
            cylinder_between((-10.30, 4.68, 1.50), (-10.30, 4.77, 1.69), 0.010, "blue", 12),
            box((-9.62, 5.22, 0.965), (0.66, 0.84, 0.026), "blue"),
            box((-9.62, 6.45, 0.965), (0.66, 0.84, 0.026), "rubber"),
            box((-9.34, 7.43, 1.025), (0.18, 0.34, 0.13), "bronze"),
            cylinder_between((-9.20, 7.43, 1.03), (-9.04, 7.43, 1.03), 0.018, "bronze", 16),
            cylinder((-9.00, 7.43, 1.03), 0.065, 0.030, "wood", 20, (0.0, math.pi / 2, 0.0)),
            box((-9.30, 7.28, 1.10), (0.16, 0.055, 0.24), "blue"),
            box((-9.30, 7.58, 1.10), (0.16, 0.055, 0.24), "blue"),
        ]
    )
    for x in (-10.48, -9.38):
        for y in (4.30, 7.70):
            precision.append(cylinder((x, y, 0.032), 0.045, 0.064, "rubber", 20))
    create_module(
        f"{PREFIX}craft_conservation_bench_precision",
        precision,
        zone="craft",
        precision=True,
        bevel=0.003,
    )


def build_characters():
    base = [
        box((9.95, 6.0, 0.055), (1.16, 5.66, 0.11), "stone"),
        box((9.95, 6.0, 0.132), (1.28, 5.78, 0.044), "stone"),
        # Low storage credenza with an inset front rather than a stage block.
        box((10.04, 6.0, 0.365), (1.02, 5.48, 0.50), "wood"),
        box((9.485, 6.0, 0.365), (0.035, 5.20, 0.38), "stone"),
        box((9.76, 6.0, 0.650), (0.94, 5.58, 0.10), "bronze"),
        # One calm conservation screen, framed with real rails and stiles.
        box((10.29, 6.0, 1.650), (0.075, 5.34, 2.10), "paper"),
        box((10.34, 3.31, 1.650), (0.15, 0.14, 2.30), "wood"),
        box((10.34, 8.69, 1.650), (0.15, 0.14, 2.30), "wood"),
        box((10.34, 6.0, 0.520), (0.15, 5.52, 0.16), "wood"),
        box((10.34, 6.0, 2.780), (0.15, 5.52, 0.16), "wood"),
        # Three quiet archival bays, aligned with the puppet groups.
        box((10.235, 4.34, 1.650), (0.035, 0.045, 2.04), "bronze"),
        box((10.235, 6.0, 1.650), (0.035, 0.045, 2.04), "bronze"),
        box((10.235, 7.66, 1.650), (0.035, 0.045, 2.04), "bronze"),
        # A narrow visitor-side caption rail does not obscure the puppets.
        box((9.545, 6.0, 0.760), (0.24, 5.22, 0.11), "wood"),
        box((9.400, 6.0, 0.810), (0.045, 5.06, 0.035), "paper"),
    ]
    create_module(f"{PREFIX}characters_conservation_screen_base", base, zone="characters", bevel=0.008)

    precision = []
    # Five storage fronts, each with a small recessed bronze pull.
    for y in (3.82, 4.91, 6.0, 7.09, 8.18):
        precision.extend(
            [
                box((9.455, y, 0.365), (0.020, 0.90, 0.30), "wood"),
                cylinder_between((9.430, y - 0.15, 0.365), (9.430, y + 0.15, 0.365), 0.011, "bronze", 16),
            ]
        )
    # Conservation mounts: rods, leather-lined clips and tiny numbered tabs.
    for index, y in enumerate((3.62, 4.78, 6.0, 7.22, 8.38), 1):
        precision.extend(
            [
                cylinder_between((10.18, y, 0.78), (10.18, y, 2.55), 0.010, "bronze", 12),
                box((10.13, y, 1.30 + 0.18 * (index % 3)), (0.055, 0.095, 0.060), "leather"),
                box((9.365, y, 0.835), (0.018, 0.22, 0.075), "bronze"),
                box((9.350, y, 0.835), (0.010, 0.15, 0.045), "paper"),
            ]
        )
    # Three warm picture-light housings replace seven exposed floor lamps.
    for y in (4.34, 6.0, 7.66):
        precision.extend(
            [
                cylinder_between((10.04, y, 2.68), (9.78, y, 2.58), 0.018, "bronze", 16),
                cylinder((9.70, y, 2.55), 0.065, 0.16, "blue", 24, (0.0, math.pi / 2, 0.0)),
                cylinder((9.605, y, 2.55), 0.045, 0.018, "backlit", 24, (0.0, math.pi / 2, 0.0)),
            ]
        )
    for y in (3.38, 8.62):
        precision.append(cylinder((10.05, y, 0.032), 0.048, 0.064, "rubber", 20))
        precision.append(cylinder((9.74, y, 0.032), 0.048, 0.064, "rubber", 20))
    create_module(
        f"{PREFIX}characters_conservation_screen_precision",
        precision,
        zone="characters",
        precision=True,
        bevel=0.003,
    )


def build_heritage():
    incline = math.radians(-6.0)
    base = [
        box((9.86, 0.0, 0.055), (1.62, 3.70, 0.11), "stone"),
        box((9.82, 0.0, 0.132), (1.76, 3.84, 0.044), "stone"),
        # Open-frame walnut credenza and inset archive drawers.
        box((10.31, -1.52, 0.405), (0.34, 0.28, 0.54), "wood"),
        box((10.31, 1.52, 0.405), (0.34, 0.28, 0.54), "wood"),
        box((9.40, -1.52, 0.405), (0.20, 0.28, 0.54), "wood"),
        box((9.40, 1.52, 0.405), (0.20, 0.28, 0.54), "wood"),
        box((10.18, 0.0, 0.255), (0.20, 2.80, 0.16), "wood"),
        box((9.92, 0.0, 0.700), (1.72, 3.72, 0.12), "bronze"),
        box((9.88, 0.0, 0.775), (1.60, 3.58, 0.055), "stone"),
        box((9.83, 0.0, 0.840), (1.44, 3.42, 0.035), "paper", (0.0, incline, 0.0)),
        # Two slim reading tablets with paper fronts and bronze lower rails.
        box((9.34, -1.05, 1.365), (0.10, 0.82, 1.05), "wood", (0.0, math.radians(-3), 0.0)),
        box((9.275, -1.05, 1.365), (0.035, 0.68, 0.90), "paper", (0.0, math.radians(-3), 0.0)),
        box((9.245, -1.05, 0.925), (0.025, 0.70, 0.055), "bronze", (0.0, math.radians(-3), 0.0)),
        box((9.34, 1.05, 1.365), (0.10, 0.82, 1.05), "wood", (0.0, math.radians(-3), 0.0)),
        box((9.275, 1.05, 1.365), (0.035, 0.68, 0.90), "paper", (0.0, math.radians(-3), 0.0)),
        box((9.245, 1.05, 0.925), (0.025, 0.70, 0.055), "bronze", (0.0, math.radians(-3), 0.0)),
    ]
    create_module(f"{PREFIX}heritage_listening_archive_base", base, zone="heritage", bevel=0.009)

    precision = []
    # Three archive fronts give the table a cabinet rhythm.
    for y in (-1.10, 0.0, 1.10):
        precision.extend(
            [
                box((9.285, y, 0.430), (0.025, 0.82, 0.30), "wood"),
                cylinder_between((9.260, y - 0.16, 0.430), (9.260, y + 0.16, 0.430), 0.011, "bronze", 16),
            ]
        )
    # Two leather-lined archive handsets with separate ear cups and cradles.
    for y in (-0.55, 0.55):
        precision.extend(
            [
                cylinder_between((9.13, y - 0.18, 0.970), (9.13, y + 0.18, 0.970), 0.035, "leather", 24),
                sphere((9.13, y - 0.225, 0.970), 0.062, "blue", 20, 10, (0.72, 1.0, 1.0)),
                sphere((9.13, y + 0.225, 0.970), 0.062, "blue", 20, 10, (0.72, 1.0, 1.0)),
                cylinder_between((9.20, y - 0.24, 0.920), (9.20, y + 0.24, 0.920), 0.014, "bronze", 14),
                cylinder_between((9.19, y + 0.24, 0.920), (9.32, y + 0.36, 0.820), 0.010, "leather", 12),
                cylinder((9.10, y + 0.36, 0.930), 0.025, 0.018, "teal", 16),
            ]
        )
    # Speaker slots and tactile volume wheels are integrated, not scattered buttons.
    for y in (-1.48, 1.48):
        for offset in (-0.12, -0.04, 0.04, 0.12):
            precision.append(box((9.08, y + offset, 0.805), (0.012, 0.025, 0.16), "blue"))
        precision.append(cylinder((9.08, y, 0.935), 0.050, 0.026, "bronze", 24, (0.0, math.pi / 2, 0.0)))
    for x in (9.32, 10.30):
        for y in (-1.66, 1.66):
            precision.append(cylinder((x, y, 0.032), 0.046, 0.064, "rubber", 20))
    create_module(
        f"{PREFIX}heritage_listening_archive_precision",
        precision,
        zone="heritage",
        precision=True,
        bevel=0.003,
    )


def build_ai():
    incline = math.radians(-7.0)
    base = [
        box((9.92, -6.0, 0.055), (1.72, 4.02, 0.11), "stone"),
        box((9.88, -6.0, 0.132), (1.88, 4.16, 0.044), "stone"),
        # A dark three-bay credenza keeps the digital layer visually grounded.
        box((10.22, -6.0, 0.440), (1.16, 3.78, 0.62), "wood"),
        box((9.605, -6.0, 0.440), (0.035, 3.56, 0.48), "stone"),
        box((9.82, -6.0, 0.775), (1.82, 4.02, 0.11), "bronze"),
        box((9.76, -6.0, 0.850), (1.68, 3.88, 0.055), "stone"),
        # Warm paper beneath low-reflection glass replaces the R4 emissive slab.
        box((9.68, -6.0, 0.930), (1.46, 3.68, 0.042), "paper", (0.0, incline, 0.0)),
        box((9.64, -6.0, 0.970), (1.40, 3.62, 0.018), "glass", (0.0, incline, 0.0)),
    ]
    # Three individually framed displays with slender bronze pivots.
    for y in (-7.30, -6.0, -4.70):
        base.extend(
            [
                cylinder_between((10.20, y, 0.910), (10.20, y, 1.250), 0.024, "bronze", 18),
                cylinder_between((10.20, y, 1.250), (9.95, y, 1.370), 0.024, "bronze", 18),
                box((9.78, y, 1.520), (0.13, 0.92, 0.68), "wood", (0.0, math.radians(5), 0.0)),
                box((9.695, y, 1.520), (0.035, 0.76, 0.52), "backlit", (0.0, math.radians(5), 0.0)),
                box((9.665, y, 1.245), (0.025, 0.72, 0.025), "teal", (0.0, math.radians(5), 0.0)),
            ]
        )
    create_module(f"{PREFIX}ai_interpretation_console_base", base, zone="ai-lab", bevel=0.008)

    precision = []
    # Three inset cabinet fronts and thin bronze pulls.
    for y in (-7.20, -6.0, -4.80):
        precision.extend(
            [
                box((9.565, y, 0.440), (0.018, 0.92, 0.42), "wood"),
                cylinder_between((9.540, y - 0.17, 0.440), (9.540, y + 0.17, 0.440), 0.011, "bronze", 16),
            ]
        )
    # Controls are grouped by station instead of becoming a full cyan keyboard.
    for station_y in (-7.24, -6.0, -4.76):
        precision.extend(
            [
                box((9.17, station_y, 1.045), (0.22, 0.72, 0.040), "blue", (0.0, incline, 0.0)),
                cylinder((9.08, station_y - 0.24, 1.085), 0.050, 0.028, "bronze", 24),
                cylinder((9.08, station_y - 0.24, 1.105), 0.021, 0.012, "teal", 16),
                cylinder((9.08, station_y + 0.24, 1.085), 0.050, 0.028, "blue", 24),
            ]
        )
        for offset in (-0.14, 0.0, 0.14):
            precision.append(box((9.10, station_y + offset, 1.075), (0.11, 0.090, 0.022), "paper", (0.0, incline, 0.0)))
    # Pivot collars, cable grommets, rear ventilation and levelling feet.
    for y in (-7.30, -6.0, -4.70):
        precision.extend(
            [
                cylinder((10.20, y, 1.250), 0.055, 0.032, "blue", 24, (0.0, math.pi / 2, 0.0)),
                cylinder((10.05, y, 0.905), 0.045, 0.018, "rubber", 20),
            ]
        )
    for y in (-7.54, -7.28, -7.02, -6.76, -6.50, -6.24, -5.98, -5.72, -5.46, -5.20, -4.94, -4.68):
        precision.append(box((10.82, y, 0.445), (0.025, 0.13, 0.045), "blue"))
    for x in (9.10, 10.65):
        for y in (-7.84, -4.16):
            precision.append(cylinder((x, y, 0.032), 0.048, 0.064, "rubber", 20))
    create_module(
        f"{PREFIX}ai_interpretation_console_precision",
        precision,
        zone="ai-lab",
        precision=True,
        bevel=0.003,
    )


def rebuild_collision(obj, center, size):
    old_mesh = obj.data if obj.type == "MESH" else None
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0, matrix=transform_for(center, size))
    mesh = bpy.data.meshes.new(f"{obj.name}_Mesh_R6")
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(bpy.data.materials[MATERIAL_NAMES["proxy"]])
    obj.data = mesh
    obj.location = (0.0, 0.0, 0.0)
    obj.rotation_euler = (0.0, 0.0, 0.0)
    obj.scale = (1.0, 1.0, 1.0)
    obj.hide_render = True
    obj.display_type = "WIRE"
    obj["zoneFurnitureCollisionVersion"] = VERSION
    if old_mesh and old_mesh.users == 0:
        bpy.data.meshes.remove(old_mesh)


def update_collisions():
    updated = []
    for name, (center, size) in COLLISION_LAYOUT.items():
        obj = bpy.data.objects.get(name)
        if obj is None:
            raise RuntimeError(f"Missing collision proxy: {name}")
        rebuild_collision(obj, center, size)
        updated.append(name)
    return updated


def anchor_signature():
    return {
        obj.name: tuple(round(value, 6) for row in obj.matrix_world for value in row)
        for obj in bpy.data.objects
        if obj.name.startswith("ANCHOR_")
    }


def hero_signature():
    return {
        obj.name: tuple(round(value, 6) for row in obj.matrix_world for value in row)
        for obj in bpy.data.collections["CSG_30_Hero_Assets"].all_objects
    }


def validate_contract():
    if not bpy.data.filepath:
        raise RuntimeError("R6 furniture refinement requires a saved compact-gallery source")
    for name in (PROP_COLLECTION, CARRIER_COLLECTION, "CSG_30_Hero_Assets", "CSG_50_Collision"):
        if bpy.data.collections.get(name) is None:
            raise RuntimeError(f"Missing canonical collection: {name}")
    missing_materials = [name for name in MATERIAL_NAMES.values() if bpy.data.materials.get(name) is None]
    if missing_materials:
        raise RuntimeError(f"Missing canonical materials: {missing_materials}")
    origin_objects = [obj for obj in bpy.data.objects if obj.name.startswith(ORIGIN_PREFIX)]
    if len(origin_objects) != 2:
        raise RuntimeError(
            "Run the Origin R6 vitrine pass before the five-zone furniture pass; "
            f"expected two Origin meshes, found {len(origin_objects)}"
        )
    manifest = Path(bpy.data.filepath).resolve().parent / "asset-licenses.json"
    if not manifest.exists() or LICENSE_ID not in manifest.read_text(encoding="utf-8"):
        raise RuntimeError(f"Missing license record {LICENSE_ID} in {manifest}")


def validate_created(created, anchors_before, heroes_before):
    if len(created) != 10:
        raise RuntimeError(f"Expected ten R6 zone furniture meshes, found {len(created)}")
    if anchor_signature() != anchors_before:
        raise RuntimeError("R6 furniture pass changed one or more semantic anchors")
    if hero_signature() != heroes_before:
        raise RuntimeError("R6 furniture pass changed one or more Hero transforms")
    leftovers = sorted(obj.name for obj in bpy.data.objects if obj.name.startswith(R4_ZONE_PREFIXES))
    if leftovers:
        raise RuntimeError(f"R4 non-Origin furniture remains: {leftovers}")
    zones = {obj.get("zoneFurnitureZone") for obj in created}
    if zones != {"regions", "craft", "characters", "heritage", "ai-lab"}:
        raise RuntimeError(f"Invalid R6 furniture zone coverage: {sorted(zones)}")
    for obj in created:
        if obj.type != "MESH" or not obj.data.polygons or not obj.data.uv_layers:
            raise RuntimeError(f"Invalid R6 furniture mesh: {obj.name}")
        if any(abs(float(value) - 1.0) > 1e-5 for value in obj.scale):
            raise RuntimeError(f"Unapplied scale on {obj.name}")
        if obj.name.endswith("_precision") and str(obj.get("runtimeProfile")) != "desktop":
            raise RuntimeError(f"Precision furniture is not desktop-only: {obj.name}")


def main():
    args = parse_args()
    validate_contract()
    anchors_before = anchor_signature()
    heroes_before = hero_signature()
    removed = remove_superseded()
    retired_carriers = retire_static_content_carriers()
    build_regions()
    build_craft()
    build_characters()
    build_heritage()
    build_ai()
    collisions = update_collisions()
    created = sorted(
        (obj for obj in bpy.data.objects if obj.get("zoneFurnitureVersion") == VERSION),
        key=lambda obj: obj.name,
    )
    validate_created(created, anchors_before, heroes_before)

    scene = bpy.context.scene
    scene["zoneFurnitureVersion"] = VERSION
    scene["zoneFurnitureZones"] = "regions / craft / characters / heritage / ai-lab"
    scene["zoneFurnitureTealPolicy"] = "status-indicators-only"
    scene["zoneFurnitureDesktopPrecision"] = True
    scene["dynamicContentCarrierPolicy"] = "single-runtime-carrier"
    if not args.no_save:
        bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath)

    report = {
        "version": VERSION,
        "source": str(Path(bpy.data.filepath).resolve()),
        "removed": removed,
        "retiredStaticCarriers": retired_carriers,
        "created": [obj.name for obj in created],
        "baseMeshes": sum(obj.get("furnitureLayer") == "base" for obj in created),
        "desktopPrecisionMeshes": sum(obj.get("furnitureLayer") == "precision" for obj in created),
        "anchorsPreserved": len(anchors_before),
        "heroesPreserved": len(heroes_before),
        "updatedCollisions": collisions,
        "saved": not args.no_save,
    }
    print("CSG_ZONE_FURNITURE_R6=" + json.dumps(report, ensure_ascii=False))


if __name__ == "__main__":
    main()
