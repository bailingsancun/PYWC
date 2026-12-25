"""Build the R6 Origin-zone archival vitrine without touching gallery contracts.

R5 used one deep, almost full-height cabinet whose opaque mass hid the content
wall behind it.  This pass replaces only the two Origin furniture meshes with
a lower, materially legible museum case:

* an inset stone toe and shadow reveal make the cabinet read as floating;
* the timber carcass is assembled from rails, stiles and drawer fronts;
* a gently inclined archival deck sits inside a five-panel glass hood;
* bronze gasket channels remain thin enough not to become a second frame;
* the desktop precision layer supplies handles, clips, levelling feet and
  layered archival objects rather than decorative noise.

The 24 anchors, zone bounds, wall carriers, lights and every non-Origin prop
are preserved.  The operation is idempotent and is intended to be run against
a copied R5 stage before promotion.

Example::

    blender -b cloud-shadow-compact-gallery-v1-r6-stage.blend \
      --python tools/compact_gallery/refine_origin_vitrine_r6.py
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


VERSION = "compact-origin-vitrine-r6"
LICENSE_ID = "self-authored-origin-vitrine-r6"
PREFIX = "CSG_R6_ORIGIN_"
PROP_COLLECTION = "CSG_40_Props"
COLLISION_NAME = "COLLISION_R2_origin_document_vitrine"
R4_ORIGIN_PREFIX = "CSG_R4_FURN_origin_"

MATERIAL_NAMES = {
    "bronze": "CSG_MAT_aged_bronze",
    "paper": "CSG_MAT_rice_paper",
    "backlit": "CSG_MAT_backlit_paper",
    "stone": "CSG_MAT_dark_honed_stone",
    "wood": "CSG_MAT_deep_walnut",
    "glass": "CSG_MAT_low_reflection_glass",
    "cinnabar": "CSG_MAT_muted_cinnabar",
    "rubber": "CSG_MAT_science_rubber_floor",
    "blue": "CSG_MAT_science_blue_metal",
    "proxy": "CSG_MAT_runtime_proxy",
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


def cylinder(position, radius, depth, material, segments=24, rotation=(0.0, 0.0, 0.0)):
    return {
        "kind": "cylinder",
        "position": position,
        "radius": radius,
        "depth": depth,
        "segments": segments,
        "material": material,
        "rotation": rotation,
    }


def cylinder_between(start, end, radius, material, segments=16):
    return {
        "kind": "cylinder_between",
        "start": start,
        "end": end,
        "radius": radius,
        "segments": segments,
        "material": material,
    }


def transform_for(position, scale, rotation=(0.0, 0.0, 0.0)):
    return (
        Matrix.Translation(Vector(position))
        @ Euler(rotation, "XYZ").to_matrix().to_4x4()
        @ Matrix.Diagonal(Vector((*scale, 1.0)))
    )


def add_part(bm, part):
    if part["kind"] == "box":
        return bmesh.ops.create_cube(
            bm,
            size=1.0,
            matrix=transform_for(part["position"], part["size"], part.get("rotation", (0.0, 0.0, 0.0))),
        )
    if part["kind"] == "cylinder":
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
    if part["kind"] == "cylinder_between":
        start = Vector(part["start"])
        end = Vector(part["end"])
        delta = end - start
        if delta.length <= 1e-6:
            raise ValueError(f"Zero-length cylinder: {part}")
        transform = (
            Matrix.Translation((start + end) / 2)
            @ delta.to_track_quat("Z", "Y").to_matrix().to_4x4()
            @ Matrix.Diagonal(Vector((part["radius"], part["radius"], delta.length, 1.0)))
        )
        return bmesh.ops.create_cone(
            bm,
            cap_ends=True,
            cap_tris=False,
            segments=int(part.get("segments", 16)),
            radius1=1.0,
            radius2=1.0,
            depth=1.0,
            matrix=transform,
        )
    raise ValueError(f"Unsupported part: {part['kind']}")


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


def create_module(name, parts, *, precision=False, bevel=0.008):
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
    obj["originVitrineVersion"] = VERSION
    obj["furnitureLayer"] = "precision" if precision else "base"
    obj["runtimeAsset"] = "details"
    if precision:
        obj["runtimeProfile"] = "desktop"
        obj["mobileExclude"] = True
    modifier = obj.modifiers.new("R6 authored edge radii", "BEVEL")
    modifier.width = bevel
    modifier.segments = 3 if precision else 2
    modifier.limit_method = "ANGLE"
    create_uv(obj)
    return obj


def remove_previous_origin():
    removed = []
    for obj in list(bpy.data.collections[PROP_COLLECTION].all_objects):
        if not (obj.name.startswith((R4_ORIGIN_PREFIX, PREFIX)) or obj.get("originVitrineVersion")):
            continue
        removed.append(obj.name)
        data = obj.data if obj.type == "MESH" else None
        bpy.data.objects.remove(obj, do_unlink=True)
        if data and data.users == 0:
            bpy.data.meshes.remove(data)
    return removed


def build_base():
    incline = math.radians(7.0)
    parts = [
        # An inset toe and 25 mm shadow reveal replace the former floor slab.
        box((-10.08, -6.00, 0.055), (1.18, 2.82, 0.11), "stone"),
        box((-10.02, -6.00, 0.137), (1.34, 3.02, 0.045), "stone"),
        # Cabinet carcass: real rails and stiles with recessed drawer faces.
        box((-10.10, -6.00, 0.205), (1.38, 3.08, 0.09), "wood"),
        box((-10.10, -6.00, 0.605), (1.38, 3.08, 0.09), "wood"),
        box((-10.10, -7.49, 0.405), (1.38, 0.10, 0.49), "wood"),
        box((-10.10, -4.51, 0.405), (1.38, 0.10, 0.49), "wood"),
        box((-10.74, -6.00, 0.405), (0.10, 2.88, 0.49), "wood"),
        box((-9.43, -6.00, 0.405), (0.045, 2.86, 0.44), "stone"),
        # Three separate inset drawer faces give the long elevation rhythm.
        box((-9.395, -6.96, 0.405), (0.035, 0.84, 0.32), "wood"),
        box((-9.395, -6.00, 0.405), (0.035, 0.84, 0.32), "wood"),
        box((-9.395, -5.04, 0.405), (0.035, 0.84, 0.32), "wood"),
        # Thin bronze deck and a recessed illuminated gasket line.
        box((-9.92, -6.00, 0.675), (1.58, 3.22, 0.075), "bronze"),
        box((-9.91, -6.00, 0.716), (1.46, 3.10, 0.018), "backlit"),
        box((-9.90, -6.00, 0.755), (1.38, 3.00, 0.055), "paper", (0.0, incline, 0.0)),
        # Five individual panes form a physically readable glass hood.
        box((-9.17, -6.00, 0.995), (0.018, 3.06, 0.48), "glass"),
        box((-10.63, -6.00, 0.995), (0.018, 3.06, 0.48), "glass"),
        box((-9.90, -7.52, 0.995), (1.46, 0.018, 0.48), "glass"),
        box((-9.90, -4.48, 0.995), (1.46, 0.018, 0.48), "glass"),
        box((-9.90, -6.00, 1.235), (1.46, 3.06, 0.018), "glass"),
        # Bottom channels seal the hood without building another heavy frame.
        box((-9.17, -6.00, 0.748), (0.045, 3.10, 0.035), "bronze"),
        box((-10.63, -6.00, 0.748), (0.045, 3.10, 0.035), "bronze"),
        box((-9.90, -7.52, 0.748), (1.46, 0.045, 0.035), "bronze"),
        box((-9.90, -4.48, 0.748), (1.46, 0.045, 0.035), "bronze"),
    ]
    return create_module(f"{PREFIX}archive_vitrine_base", parts, bevel=0.009)


def build_precision():
    incline = math.radians(7.0)
    parts = []

    # Recessed bronze pulls float clear of the drawer fronts.
    for y in (-6.96, -6.00, -5.04):
        parts.extend(
            [
                cylinder_between((-9.354, y - 0.18, 0.415), (-9.354, y + 0.18, 0.415), 0.013, "bronze", 16),
                cylinder((-9.366, y - 0.18, 0.415), 0.024, 0.028, "bronze", 16, (0.0, math.pi / 2, 0.0)),
                cylinder((-9.366, y + 0.18, 0.415), 0.024, 0.028, "bronze", 16, (0.0, math.pi / 2, 0.0)),
            ]
        )

    # Eight levelling feet are visible only at grazing angles.
    for x in (-10.48, -9.68):
        for y in (-7.27, -6.43, -5.57, -4.73):
            parts.append(cylinder((x, y, 0.035), 0.042, 0.07, "rubber", 20))

    # Minimal glass clips: four per long pane, no decorative corner posts.
    for x in (-10.645, -9.155):
        for y in (-7.43, -4.57):
            for z in (0.78, 1.205):
                parts.append(box((x, y, z), (0.055, 0.075, 0.045), "bronze"))

    # Layered archival objects follow the inclined deck instead of floating.
    parts.extend(
        [
            box((-9.79, -6.52, 0.825), (0.68, 0.92, 0.025), "blue", (0.0, incline, math.radians(-3))),
            box((-9.75, -6.51, 0.850), (0.56, 0.78, 0.018), "paper", (0.0, incline, math.radians(-3))),
            box((-9.72, -6.50, 0.869), (0.47, 0.68, 0.010), "paper", (0.0, incline, math.radians(-3))),
            box((-9.72, -5.62, 0.840), (0.52, 0.48, 0.030), "cinnabar", (0.0, incline, math.radians(5))),
            box((-9.70, -5.60, 0.864), (0.42, 0.38, 0.012), "paper", (0.0, incline, math.radians(5))),
            # Small neutral caption rail, deliberately separate from the
            # runtime media panel and below the visitor's primary sightline.
            box((-9.38, -5.02, 0.805), (0.22, 0.58, 0.018), "bronze", (0.0, incline, 0.0)),
            box((-9.36, -5.02, 0.824), (0.16, 0.48, 0.010), "paper", (0.0, incline, 0.0)),
        ]
    )
    return create_module(f"{PREFIX}archive_vitrine_precision", parts, precision=True, bevel=0.003)


def rebuild_collision():
    obj = bpy.data.objects.get(COLLISION_NAME)
    if obj is None:
        raise RuntimeError(f"Missing Origin collision proxy: {COLLISION_NAME}")
    old_mesh = obj.data if obj.type == "MESH" else None
    bm = bmesh.new()
    bmesh.ops.create_cube(
        bm,
        size=1.0,
        matrix=transform_for((-9.90, -6.00, 0.63), (1.78, 3.30, 1.26)),
    )
    mesh = bpy.data.meshes.new(f"{COLLISION_NAME}_Mesh_R6")
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(bpy.data.materials[MATERIAL_NAMES["proxy"]])
    obj.data = mesh
    obj.location = (0.0, 0.0, 0.0)
    obj.rotation_euler = (0.0, 0.0, 0.0)
    obj.scale = (1.0, 1.0, 1.0)
    obj.hide_render = True
    obj.display_type = "WIRE"
    obj["originVitrineCollisionVersion"] = VERSION
    if old_mesh and old_mesh.users == 0:
        bpy.data.meshes.remove(old_mesh)


def anchor_signature():
    return {
        obj.name: tuple(round(value, 6) for row in obj.matrix_world for value in row)
        for obj in bpy.data.objects
        if obj.name.startswith("ANCHOR_")
    }


def validate_contract():
    if not bpy.data.filepath:
        raise RuntimeError("R6 Origin refinement requires a saved compact-gallery source")
    if bpy.data.collections.get(PROP_COLLECTION) is None:
        raise RuntimeError(f"Missing collection {PROP_COLLECTION}")
    missing = [name for name in MATERIAL_NAMES.values() if bpy.data.materials.get(name) is None]
    if missing:
        raise RuntimeError(f"Missing canonical materials: {missing}")
    manifest = Path(bpy.data.filepath).resolve().parent / "asset-licenses.json"
    if not manifest.exists() or LICENSE_ID not in manifest.read_text(encoding="utf-8"):
        raise RuntimeError(f"Missing license record {LICENSE_ID} in {manifest}")


def validate_created(created, anchors_before):
    if len(created) != 2:
        raise RuntimeError(f"Expected two Origin R6 meshes, found {len(created)}")
    if anchor_signature() != anchors_before:
        raise RuntimeError("R6 Origin pass changed one or more semantic anchors")
    if any(obj.name.startswith(R4_ORIGIN_PREFIX) for obj in bpy.data.objects):
        raise RuntimeError("R4 Origin furniture remains after R6 replacement")
    for obj in created:
        if obj.type != "MESH" or not obj.data.polygons or not obj.data.uv_layers:
            raise RuntimeError(f"Invalid R6 Origin mesh: {obj.name}")
        if any(abs(float(value) - 1.0) > 1e-5 for value in obj.scale):
            raise RuntimeError(f"Unapplied scale on {obj.name}")


def main():
    args = parse_args()
    validate_contract()
    anchors_before = anchor_signature()
    removed = remove_previous_origin()
    build_base()
    build_precision()
    rebuild_collision()
    created = sorted(
        (obj for obj in bpy.data.objects if obj.get("originVitrineVersion") == VERSION),
        key=lambda obj: obj.name,
    )
    validate_created(created, anchors_before)

    bpy.context.scene["originVitrineVersion"] = VERSION
    bpy.context.scene["originVitrineOverallHeight"] = 1.244
    bpy.context.scene["originVitrineDesktopPrecision"] = True
    if not args.no_save:
        bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath)

    report = {
        "version": VERSION,
        "source": str(Path(bpy.data.filepath).resolve()),
        "removed": removed,
        "created": [obj.name for obj in created],
        "baseVertices": created[0].data.vertices.__len__(),
        "precisionVertices": created[1].data.vertices.__len__(),
        "anchorsPreserved": len(anchors_before),
        "collision": COLLISION_NAME,
        "saved": not args.no_save,
    }
    print("CSG_ORIGIN_VITRINE_R6=" + json.dumps(report, ensure_ascii=False))


if __name__ == "__main__":
    main()
