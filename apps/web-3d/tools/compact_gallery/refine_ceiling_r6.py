"""Replace the layered R5 ceiling with the quiet R6 museum ceiling.

The previous ceiling accumulated the bootstrap coffers, a central recess,
three nested halo frames, six acoustic rafts, six bay canopies, HVAC grilles,
four lighting rails, cove strips and eighteen visible spot heads.  From eye
level those independent layers competed with the exhibits and made the room
read as a ceiling-fixture showroom.

R6 deliberately reduces the visible hierarchy to three authored elements:

* one continuous warm-white ceiling field, split only for construction;
* one recessed black equipment seam on the gallery centreline;
* one two-rail track-light system with a single visible head per zone.

The lower entrance ceiling uses the same field-and-seam language.  Existing
bake-only lights and the established 1 SUN + 8 SPOT runtime contract are not
changed.  The pass is idempotent and must be run after the R3/R5 architecture
and lighting passes on a copied stage before promotion.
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


VERSION = "compact-ceiling-r6"
LICENSE_ID = "self-authored-ceiling-r6"
ARCH_COLLECTION = "CSG_10_Architecture"
PREFIX = "CSG_R6_CEILING_"

MATERIAL_NAMES = {
    "ceiling": "CSG_MAT_warm_gallery_plaster",
    "graphite": "CSG_MAT_graphite_anodized",
    "lens": "CSG_MAT_backlit_paper",
}

# These objects are superseded in full.  Header canopies are included because
# their six low horizontal slabs were visually indistinguishable from another
# ceiling tier; the vertical identity lights and wall architecture remain.
SUPERSEDED_EXACT = {
    "CSG_ARCH_ceiling_coffer_panels",
    "CSG_ARCH_central_ceiling_recess",
    "CSG_ARCH_perimeter_paper_light_reveals",
    "CSG_R3_ARCH_ceiling_primary_frames",
    "CSG_R3_ARCH_ceiling_acoustic_rafts",
    "CSG_R3_ARCH_hvac_slot_grilles",
    "CSG_R3_ARCH_entry_ceiling_and_reveal",
}
SUPERSEDED_SUFFIXES = ("_header_canopy",)
R5_LIGHT_RIG_PREFIX = "CSG_L3_RIG_"

ZONE_LIGHTS = (
    "CSG_LIGHT_origin_spot",
    "CSG_LIGHT_regions_spot",
    "CSG_LIGHT_craft_spot",
    "CSG_LIGHT_ai_spot",
    "CSG_LIGHT_heritage_spot",
    "CSG_LIGHT_characters_spot",
)


def parse_args():
    raw = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--no-save", action="store_true")
    return parser.parse_args(raw)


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


def cylinder_between(start, end, radius, material, segments=20):
    return {
        "kind": "cylinder_between",
        "start": tuple(start),
        "end": tuple(end),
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
            segments=int(part.get("segments", 20)),
            radius1=1.0,
            radius2=1.0,
            depth=1.0,
            matrix=transform,
        )
    raise ValueError(f"Unsupported part kind: {part['kind']}")


def create_uv(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    obj.data.uv_layers.new(name="UVMap")
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.008)
    bpy.ops.object.mode_set(mode="OBJECT")
    obj.select_set(False)


def create_module(name, parts, *, role, bevel):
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
    bpy.data.collections[ARCH_COLLECTION].objects.link(obj)
    for key in material_keys:
        obj.data.materials.append(bpy.data.materials[MATERIAL_NAMES[key]])
    obj["licenseAssetId"] = LICENSE_ID
    obj["ceilingRevision"] = VERSION
    obj["ceilingRole"] = role
    obj["runtimeAsset"] = "shell"
    obj["csgBakeGroup"] = "ceiling-r6"
    modifier = obj.modifiers.new("R6 controlled edge radius", "BEVEL")
    modifier.width = bevel
    modifier.segments = 2
    modifier.limit_method = "ANGLE"
    create_uv(obj)
    return obj


def should_remove(obj):
    return (
        obj.name.startswith((PREFIX, R5_LIGHT_RIG_PREFIX))
        or obj.name in SUPERSEDED_EXACT
        or obj.name.endswith(SUPERSEDED_SUFFIXES)
        or obj.get("ceilingRevision") == VERSION
    )


def remove_superseded():
    removed = []
    for obj in list(bpy.data.objects):
        if not should_remove(obj):
            continue
        removed.append(obj.name)
        data = obj.data if obj.type == "MESH" else None
        bpy.data.objects.remove(obj, do_unlink=True)
        if data and data.users == 0:
            bpy.data.meshes.remove(data)
    return sorted(removed)


def build_ceiling_field():
    # Main hall: two construction-size slabs read as one uninterrupted field.
    # Their 260 mm centre gap exposes a single recessed equipment seam.  A
    # quiet perimeter shadow gap keeps the field off the four walls.
    parts = [
        box((-7.28, 1.52, 5.055), (14.30, 20.12, 0.080), "ceiling"),
        box((7.28, 1.52, 5.055), (14.30, 20.12, 0.080), "ceiling"),
        box((0.0, 1.52, 5.055), (0.26, 20.12, 0.050), "graphite"),
        # The low entrance ceiling repeats exactly the same hierarchy.
        box((-1.83, -10.30, 3.085), (3.48, 3.08, 0.060), "ceiling"),
        box((1.83, -10.30, 3.085), (3.48, 3.08, 0.060), "ceiling"),
        box((0.0, -10.30, 3.085), (0.18, 3.08, 0.038), "graphite"),
    ]
    return create_module(f"{PREFIX}quiet_field", parts, role="continuous-field", bevel=0.006)


def light_direction(light):
    direction = light.matrix_world.to_quaternion() @ Vector((0.0, 0.0, -1.0))
    if direction.length <= 1e-6:
        raise RuntimeError(f"Invalid direction on {light.name}")
    return direction.normalized()


def build_track_system():
    parts = [
        # One system expressed as a paired rail, not four competing tracks.
        box((-9.40, 0.0, 4.925), (0.075, 17.70, 0.075), "graphite"),
        box((9.40, 0.0, 4.925), (0.075, 17.70, 0.075), "graphite"),
    ]

    for light_name in ZONE_LIGHTS:
        light = bpy.data.objects[light_name]
        pivot = Vector((light.location.x, light.location.y, 4.70))
        direction = light_direction(light)
        rear = pivot - direction * 0.105
        front = pivot + direction * 0.125
        parts.extend(
            [
                cylinder_between((pivot.x, pivot.y, 4.89), rear, 0.025, "graphite", 16),
                cylinder_between(rear, front, 0.095, "graphite", 28),
                cylinder_between(front, front + direction * 0.018, 0.076, "lens", 28),
            ]
        )

    # The established centre and entry runtime spots are represented as two
    # recessed apertures in the equipment seams instead of extra hanging rigs.
    parts.extend(
        [
            cylinder((0.0, 0.0, 5.016), 0.115, 0.030, "graphite", 32),
            cylinder((0.0, 0.0, 4.997), 0.081, 0.012, "lens", 32),
            cylinder((0.0, -10.30, 3.057), 0.105, 0.030, "graphite", 32),
            cylinder((0.0, -10.30, 3.038), 0.074, 0.012, "lens", 32),
        ]
    )
    return create_module(f"{PREFIX}track_system", parts, role="six-zone-track", bevel=0.003)


def anchor_signature():
    return {
        obj.name: tuple(round(value, 6) for row in obj.matrix_world for value in row)
        for obj in bpy.data.objects
        if obj.name.startswith("ANCHOR_")
    }


def light_signature():
    return {
        obj.name: (
            obj.type,
            obj.data.type,
            tuple(round(value, 6) for row in obj.matrix_world for value in row),
            bool(obj.get("runtimeExclude", False)),
        )
        for obj in bpy.data.objects
        if obj.type == "LIGHT"
    }


def validate_contract():
    if not bpy.data.filepath:
        raise RuntimeError("R6 ceiling refinement requires a saved compact-gallery source")
    if bpy.data.collections.get(ARCH_COLLECTION) is None:
        raise RuntimeError(f"Missing collection {ARCH_COLLECTION}")
    missing_materials = [name for name in MATERIAL_NAMES.values() if bpy.data.materials.get(name) is None]
    if missing_materials:
        raise RuntimeError(f"Missing canonical materials: {missing_materials}")
    missing_lights = [name for name in ZONE_LIGHTS if bpy.data.objects.get(name) is None]
    if missing_lights:
        raise RuntimeError(f"Missing runtime zone lights: {missing_lights}")
    manifest = Path(bpy.data.filepath).resolve().parent / "asset-licenses.json"
    if not manifest.exists() or LICENSE_ID not in manifest.read_text(encoding="utf-8"):
        raise RuntimeError(f"Missing license record {LICENSE_ID} in {manifest}")


def validate_created(created, anchors_before, lights_before):
    if len(created) != 2:
        raise RuntimeError(f"Expected two R6 ceiling meshes, found {len(created)}")
    if anchor_signature() != anchors_before:
        raise RuntimeError("R6 ceiling pass changed one or more semantic anchors")
    if light_signature() != lights_before:
        raise RuntimeError("R6 ceiling pass changed the authored light contract")
    leftovers = sorted(obj.name for obj in bpy.data.objects if obj.name.startswith(R5_LIGHT_RIG_PREFIX))
    if leftovers:
        raise RuntimeError(f"R5 visible lighting rig remains: {leftovers}")
    if any(obj.name in SUPERSEDED_EXACT or obj.name.endswith(SUPERSEDED_SUFFIXES) for obj in bpy.data.objects):
        raise RuntimeError("One or more superseded ceiling layers remain")
    for obj in created:
        if obj.type != "MESH" or not obj.data.polygons or not obj.data.uv_layers:
            raise RuntimeError(f"Invalid R6 ceiling mesh: {obj.name}")
        if any(abs(float(value) - 1.0) > 1e-5 for value in obj.scale):
            raise RuntimeError(f"Unapplied scale on {obj.name}")


def main():
    args = parse_args()
    validate_contract()
    anchors_before = anchor_signature()
    lights_before = light_signature()
    removed = remove_superseded()
    build_ceiling_field()
    build_track_system()
    created = sorted(
        (obj for obj in bpy.data.objects if obj.get("ceilingRevision") == VERSION),
        key=lambda obj: obj.name,
    )
    validate_created(created, anchors_before, lights_before)

    scene = bpy.context.scene
    scene["ceilingRevision"] = VERSION
    scene["ceilingVisibleHierarchy"] = "warm-field / equipment-seam / paired-track"
    scene["ceilingVisibleTrackHeads"] = 6
    scene["ceilingRuntimeLightsPreserved"] = 9
    if not args.no_save:
        bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath)

    report = {
        "version": VERSION,
        "source": str(Path(bpy.data.filepath).resolve()),
        "removed": removed,
        "created": [obj.name for obj in created],
        "anchorsPreserved": len(anchors_before),
        "lightsPreserved": len(lights_before),
        "runtimeLights": sum(
            obj.type == "LIGHT" and not bool(obj.get("runtimeExclude", False)) for obj in bpy.data.objects
        ),
        "visibleTrackHeads": 6,
        "saved": not args.no_save,
    }
    print("CSG_CEILING_R6=" + json.dumps(report, ensure_ascii=False))


if __name__ == "__main__":
    main()
