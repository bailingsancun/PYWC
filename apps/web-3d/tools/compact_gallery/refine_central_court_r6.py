"""Build the R6.1 central shadow-scroll installation and quiet entry identity.

The first R6 court placed three life-size, front-facing puppets inside a tall
glass case.  Their scale, eye-like perforations and overhead hotspot read as a
confrontational character display.  This idempotent pass archives that authored
group from render/runtime, lowers the conservation case and replaces the figures
with a horizontal, double-sided paper light-scroll.  Layered mountain, cloud and
control-rod silhouettes explain the craft without recreating a human presence.

Run only on the copied R6 stage before the five-file promotion::

    blender -b cloud-shadow-compact-gallery-v1-r6-stage.blend \
      --python tools/compact_gallery/refine_central_court_r6.py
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


VERSION = "compact-central-scroll-r6-1"
LICENSE_ID = "self-authored-central-court-r6"
PREFIX = "CSG_R6_CENTRAL_"
ARCH_COLLECTION = "CSG_10_Architecture"
HERO_COLLECTION = "CSG_30_Hero_Assets"
COLLISION_COLLECTION = "CSG_50_Collision"
PUPPET_PREFIX = "CSG_HERO_central_puppet_"

MATERIAL_NAMES = {
    "plaster": "CSG_MAT_warm_gallery_plaster",
    "stone": "CSG_MAT_dark_honed_stone",
    "wood": "CSG_MAT_deep_walnut",
    "bronze": "CSG_MAT_aged_bronze",
    "paper": "CSG_MAT_rice_paper",
    "backlit": "CSG_MAT_backlit_paper",
    "leather": "CSG_MAT_shadow_leather",
    "glass": "CSG_MAT_R6_court_glass",
    "graphite": "CSG_MAT_graphite_anodized",
    "cinnabar": "CSG_MAT_muted_cinnabar",
    "proxy": "CSG_MAT_runtime_proxy",
}
GLASS_SOURCE = "CSG_MAT_low_reflection_glass"

OLD_CENTRAL_OBJECTS = {
    "CSG_HERO_central_inkstone_plinth",
    "CSG_HERO_central_bronze_rim",
    "CSG_HERO_central_inner_glow",
    "CSG_R2_ARCH_entry_inner_portal",
    "CSG_R2_ARCH_static_sign_text_muted_cinnabar",
    *(f"CSG_HERO_shadow_screen_{index:02d}" for index in range(1, 7)),
}

CENTRAL_COLLISIONS = {
    "COLLISION_central_left": ((-1.20, 0.0, 0.52), (2.40, 1.90, 1.04)),
    "COLLISION_central_right": ((1.20, 0.0, 0.52), (2.40, 1.90, 1.04)),
}


def parse_args():
    raw = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--no-save", action="store_true")
    return parser.parse_args(raw)


def box(position, size, material, rotation=(0.0, 0.0, 0.0)):
    return {
        "position": tuple(position),
        "size": tuple(size),
        "material": material,
        "rotation": tuple(rotation),
    }


def prism(points, y, depth, material):
    """Return a thin closed X/Z silhouette for the composite scroll mesh."""

    return {
        "points": tuple((float(x), float(z)) for x, z in points),
        "y": float(y),
        "depth": float(depth),
        "material": material,
    }


def circle_points(center, radius, segments=20):
    cx, cz = center
    return tuple(
        (
            cx + math.cos((2.0 * math.pi * index) / segments) * radius,
            cz + math.sin((2.0 * math.pi * index) / segments) * radius,
        )
        for index in range(segments)
    )


def bar_between_xz(start, end, y, depth, width, material):
    """Create a slender rectangular rod between two X/Z points."""

    x1, z1 = start
    x2, z2 = end
    dx = x2 - x1
    dz = z2 - z1
    length = math.hypot(dx, dz)
    if length <= 1e-6:
        raise ValueError("Scroll rod endpoints must be distinct")
    return box(
        ((x1 + x2) * 0.5, y, (z1 + z2) * 0.5),
        (length, depth, width),
        material,
        (0.0, -math.atan2(dz, dx), 0.0),
    )


def transform_for(position, scale, rotation=(0.0, 0.0, 0.0)):
    return (
        Matrix.Translation(Vector(position))
        @ Euler(rotation, "XYZ").to_matrix().to_4x4()
        @ Matrix.Diagonal(Vector((*scale, 1.0)))
    )


def create_uv(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    if not obj.data.uv_layers:
        obj.data.uv_layers.new(name="UVMap")
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.008)
    bpy.ops.object.mode_set(mode="OBJECT")
    obj.select_set(False)


def ensure_court_glass():
    """Create a genuinely low-reflection material for the large central case.

    The canonical glass is intentionally dark enough for small display hoods.
    Four full-height panes multiply that tint, so the central case uses a
    lighter self-authored variant while retaining physical transmission.
    """

    material = bpy.data.materials.get(MATERIAL_NAMES["glass"])
    source = bpy.data.materials.get(GLASS_SOURCE)
    if source is None:
        raise RuntimeError(f"Missing central glass source material: {GLASS_SOURCE}")
    if material is None:
        material = source.copy()
        material.name = MATERIAL_NAMES["glass"]
    material.diffuse_color = (0.64, 0.72, 0.70, 0.13)
    material["licenseAssetId"] = LICENSE_ID
    material["centralCourtRevision"] = VERSION
    if hasattr(material, "surface_render_method"):
        material.surface_render_method = "DITHERED"
    if material.use_nodes:
        principled = next((node for node in material.node_tree.nodes if node.type == "BSDF_PRINCIPLED"), None)
        if principled:
            values = {
                "Base Color": (0.64, 0.72, 0.70, 1.0),
                "Metallic": 0.0,
                "Roughness": 0.12,
                "IOR": 1.45,
                "Alpha": 0.13,
                "Transmission Weight": 0.82,
            }
            for input_name, value in values.items():
                socket = principled.inputs.get(input_name)
                if socket is not None:
                    socket.default_value = value
    return material


def add_prism_to_bmesh(bm, part, material_index):
    points = part["points"]
    if len(points) < 3:
        raise ValueError("A scroll silhouette prism needs at least three points")
    front_y = part["y"] - part["depth"] * 0.5
    back_y = part["y"] + part["depth"] * 0.5
    front = [bm.verts.new((x, front_y, z)) for x, z in points]
    back = [bm.verts.new((x, back_y, z)) for x, z in points]
    faces = [bm.faces.new(tuple(reversed(front))), bm.faces.new(tuple(back))]
    for index in range(len(points)):
        next_index = (index + 1) % len(points)
        faces.append(
            bm.faces.new((front[index], front[next_index], back[next_index], back[index]))
        )
    for face in faces:
        face.material_index = material_index


def create_module(
    name,
    parts,
    *,
    role,
    bevel=0.006,
    prisms=(),
    collection_name=ARCH_COLLECTION,
    runtime_asset="shell",
):
    material_keys = []
    for part in (*parts, *prisms):
        if part["material"] not in material_keys:
            material_keys.append(part["material"])
    material_indices = {key: index for index, key in enumerate(material_keys)}

    bm = bmesh.new()
    for part in parts:
        result = bmesh.ops.create_cube(
            bm,
            size=1.0,
            matrix=transform_for(part["position"], part["size"], part["rotation"]),
        )
        faces = {face for vertex in result["verts"] for face in vertex.link_faces}
        for face in faces:
            face.material_index = material_indices[part["material"]]
    for part in prisms:
        add_prism_to_bmesh(bm, part, material_indices[part["material"]])
    bm.normal_update()

    mesh = bpy.data.meshes.new(f"{name}_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    mesh.validate(verbose=False)
    mesh.update()

    obj = bpy.data.objects.new(name, mesh)
    bpy.data.collections[collection_name].objects.link(obj)
    for key in material_keys:
        obj.data.materials.append(bpy.data.materials[MATERIAL_NAMES[key]])
    obj["licenseAssetId"] = LICENSE_ID
    obj["centralCourtRevision"] = VERSION
    obj["centralCourtRole"] = role
    obj["runtimeAsset"] = runtime_asset
    obj["bakeStatic"] = True
    if bevel > 0:
        modifier = obj.modifiers.new("R6 central controlled edge radius", "BEVEL")
        modifier.width = bevel
        modifier.segments = 2
        modifier.limit_method = "ANGLE"
    create_uv(obj)
    return obj


def create_text_mesh(name, body, position, facing, material_key, *, size):
    bpy.ops.object.text_add(location=position)
    obj = bpy.context.active_object
    obj.name = name
    obj.data.name = f"{name}_Curve"
    obj.data.body = body
    obj.data.align_x = "CENTER"
    obj.data.align_y = "CENTER"
    obj.data.size = size
    obj.data.space_character = 1.02
    obj.data.extrude = 0.004
    obj.data.bevel_depth = 0.001
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = Vector(facing).to_track_quat("Z", "Y")
    obj.rotation_mode = "XYZ"
    obj.data.materials.append(bpy.data.materials[MATERIAL_NAMES[material_key]])
    obj["licenseAssetId"] = LICENSE_ID
    obj["centralCourtRevision"] = VERSION
    obj["centralCourtRole"] = "entry-identity"
    obj["runtimeAsset"] = "shell"
    for owner in list(obj.users_collection):
        owner.objects.unlink(obj)
    bpy.data.collections[ARCH_COLLECTION].objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.convert(target="MESH")
    obj.data.name = f"{name}_Mesh"
    create_uv(obj)
    return obj


def delete_object(obj):
    data = obj.data if getattr(obj, "data", None) is not None else None
    bpy.data.objects.remove(obj, do_unlink=True)
    if data and data.users == 0:
        if isinstance(data, bpy.types.Mesh):
            bpy.data.meshes.remove(data)
        elif isinstance(data, bpy.types.Curve):
            bpy.data.curves.remove(data)


def archive_central_puppets():
    """Preserve authored source objects while removing them from QA/runtime.

    The animation roots live in ``CSG_70_Animation`` while their child meshes
    live in ``CSG_30_Hero_Assets``.  Every member must carry the exclusion flag;
    excluding only the visible children can still allow empty animated roots to
    leak into a selected glTF hierarchy.
    """

    archived = []
    action_names = []
    for obj in sorted(
        (candidate for candidate in bpy.data.objects if candidate.name.startswith(PUPPET_PREFIX)),
        key=lambda value: value.name,
    ):
        action = obj.animation_data.action if obj.animation_data else None
        if action is not None:
            action_names.append(action.name)
        obj["runtimeExclude"] = True
        obj["centralCourtArchivedBy"] = VERSION
        obj.hide_render = True
        obj.hide_viewport = True
        obj.hide_set(True)
        archived.append(obj.name)
    if not archived:
        raise RuntimeError("Missing authored central puppet group to archive")
    return archived, sorted(set(action_names))


def remove_superseded():
    removed = []
    for obj in list(bpy.data.objects):
        if not (
            obj.name.startswith(PREFIX)
            or obj.name in OLD_CENTRAL_OBJECTS
            or (obj.type == "MESH" and obj.get("centralCourtRevision") == VERSION)
        ):
            continue
        removed.append(obj.name)
        delete_object(obj)
    return sorted(removed)


def prune_old_entry_title():
    """Remove only CLOUD SHADOW from the joined bronze sign mesh.

    The original R2 optimization joined the entry title and five bronze zone
    labels.  Selecting vertices in world space preserves the six bay labels
    while deleting the oversized entry component.
    """

    obj = bpy.data.objects.get("CSG_R2_ARCH_static_sign_text_aged_bronze")
    if obj is None or obj.type != "MESH":
        return 0
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    matrix = obj.matrix_world.copy()
    selected = []
    for vertex in bm.verts:
        world = matrix @ vertex.co
        if abs(world.x) < 3.20 and -6.80 < world.y < -6.30 and 2.30 < world.z < 3.05:
            selected.append(vertex)
    count = len(selected)
    if selected:
        bmesh.ops.delete(bm, geom=selected, context="VERTS")
        bm.to_mesh(obj.data)
        obj.data.validate(verbose=False)
        obj.data.update()
        obj["entryTitlePrunedBy"] = VERSION
    bm.free()
    return count


def build_central_vitrine():
    parts = [
        # The footprint stays generous enough to read as a collection object,
        # while its depth and height are cut nearly in half.  This opens the
        # cross aisle and removes the former full-height glass-cage effect.
        box((0.0, 0.0, 0.060), (4.80, 1.90, 0.120), "stone"),
        box((0.0, 0.0, 0.137), (4.62, 1.75, 0.034), "graphite"),
        box((0.0, 0.0, 0.205), (4.52, 1.68, 0.102), "plaster"),
        box((0.0, 0.0, 0.274), (4.40, 1.58, 0.036), "bronze"),
        box((0.0, 0.0, 0.310), (4.28, 1.48, 0.036), "paper"),
        # A low, lidded conservation hood protects the scroll without framing
        # it as a room-sized cage.  Bronze members stay deliberately hairline.
        box((0.0, -0.745, 1.160), (4.24, 0.018, 1.650), "glass"),
        box((0.0, 0.745, 1.160), (4.24, 0.018, 1.650), "glass"),
        box((-2.11, 0.0, 1.160), (0.018, 1.50, 1.650), "glass"),
        box((2.11, 0.0, 1.160), (0.018, 1.50, 1.650), "glass"),
        box((0.0, 0.0, 1.986), (4.24, 1.50, 0.018), "glass"),
    ]
    for x in (-2.15, 2.15):
        for y in (-0.77, 0.77):
            parts.append(box((x, y, 1.160), (0.036, 0.036, 1.690), "bronze"))
    for y in (-0.77, 0.77):
        parts.append(box((0.0, y, 2.005), (4.34, 0.036, 0.036), "bronze"))
        parts.append(box((0.0, y, 0.333), (4.34, 0.036, 0.036), "bronze"))
    for x in (-2.15, 2.15):
        parts.append(box((x, 0.0, 2.005), (0.036, 1.58, 0.036), "bronze"))
        parts.append(box((x, 0.0, 0.333), (0.036, 1.58, 0.036), "bronze"))
    # A single caption rest replaces the former three figure labels.
    parts.append(box((0.0, -0.835, 0.405), (1.12, 0.220, 0.026), "paper", (math.radians(-8), 0.0, 0.0)))
    parts.append(box((0.0, -0.858, 0.346), (1.18, 0.055, 0.022), "bronze"))
    return create_module(f"{PREFIX}court_vitrine", parts, role="central-vitrine", bevel=0.005)


def build_shadow_scroll():
    """Build one double-sided, non-figurative shadow-puppet light scroll."""

    parts = [
        # A warm luminous core is surrounded by rice-paper margins and an
        # exceptionally thin bronze reveal.  It reads as one horizontal window
        # from the entry, not as three portrait bays.
        box((0.0, 0.0, 1.170), (3.62, 0.055, 0.880), "backlit"),
        box((0.0, 0.0, 1.655), (3.78, 0.075, 0.090), "paper"),
        box((0.0, 0.0, 0.685), (3.78, 0.075, 0.090), "paper"),
        box((-1.845, 0.0, 1.170), (0.090, 0.075, 1.060), "paper"),
        box((1.845, 0.0, 1.170), (0.090, 0.075, 1.060), "paper"),
        box((0.0, 0.0, 1.725), (3.96, 0.095, 0.030), "bronze"),
        box((0.0, 0.0, 0.615), (3.96, 0.095, 0.030), "bronze"),
        box((-1.965, 0.0, 1.170), (0.030, 0.095, 1.140), "bronze"),
        box((1.965, 0.0, 1.170), (0.030, 0.095, 1.140), "bronze"),
    ]
    silhouettes = []
    rear_ridge = (
        (-1.72, 0.760),
        (-1.72, 0.875),
        (-1.42, 1.010),
        (-1.13, 0.895),
        (-0.78, 1.170),
        (-0.40, 0.900),
        (-0.05, 1.090),
        (0.32, 0.885),
        (0.67, 1.080),
        (1.05, 0.900),
        (1.40, 1.045),
        (1.72, 0.880),
        (1.72, 0.760),
    )
    front_ridge = (
        (-1.72, 0.745),
        (-1.72, 0.820),
        (-1.48, 0.930),
        (-1.18, 0.830),
        (-0.88, 1.015),
        (-0.56, 0.820),
        (-0.18, 0.960),
        (0.16, 0.815),
        (0.48, 0.985),
        (0.82, 0.830),
        (1.16, 0.955),
        (1.48, 0.835),
        (1.72, 0.900),
        (1.72, 0.745),
    )
    long_cloud = (
        (-1.54, 1.345),
        (-1.38, 1.345),
        (-1.30, 1.440),
        (-1.18, 1.400),
        (-1.05, 1.485),
        (-0.91, 1.405),
        (-0.73, 1.405),
        (-0.66, 1.350),
        (-0.86, 1.320),
        (-1.54, 1.320),
    )
    small_cloud = (
        (0.06, 1.330),
        (0.20, 1.330),
        (0.28, 1.410),
        (0.39, 1.375),
        (0.50, 1.445),
        (0.63, 1.375),
        (0.82, 1.375),
        (0.88, 1.325),
        (0.64, 1.300),
        (0.06, 1.300),
    )
    seal = ((1.37, 0.790), (1.53, 0.790), (1.53, 0.940), (1.37, 0.940))

    # Duplicate the shallow scenery on both faces so the north and south
    # circulation routes receive an equally complete composition.
    for side in (-1.0, 1.0):
        rear_y = side * 0.034
        front_y = side * 0.045
        silhouettes.extend(
            (
                prism(rear_ridge, rear_y, 0.010, "bronze"),
                prism(front_ridge, front_y, 0.012, "leather"),
                prism(long_cloud, front_y, 0.012, "leather"),
                prism(small_cloud, front_y, 0.012, "bronze"),
                prism(seal, front_y, 0.012, "cinnabar"),
            )
        )
        parts.extend(
            (
                bar_between_xz((-1.68, 0.675), (-1.19, 1.365), front_y, 0.012, 0.014, "bronze"),
                bar_between_xz((1.66, 0.675), (0.57, 1.350), front_y, 0.012, 0.014, "bronze"),
                bar_between_xz((-0.18, 0.675), (0.02, 1.010), front_y, 0.012, 0.012, "bronze"),
            )
        )

    obj = create_module(
        f"{PREFIX}shadow_scroll",
        parts,
        prisms=silhouettes,
        role="central-shadow-scroll",
        bevel=0.003,
        collection_name=HERO_COLLECTION,
        runtime_asset="hero",
    )
    obj["scrollComposition"] = "double-sided mountain-cloud shadow theatre"
    obj["scrollHumanFigures"] = 0
    return obj


def build_entry_identity():
    # The identity moves onto the west entry cheek. A suspended cross-aisle
    # sign remains visually huge at the player spawn even when its dimensions
    # are reduced; the wall plaque keeps the central ceiling and vitrine open.
    parts = [
        box((-3.485, -10.30, 2.05), (0.070, 1.84, 0.90), "wood"),
        box((-3.438, -10.30, 2.05), (0.024, 1.70, 0.76), "paper"),
        box((-3.418, -10.30, 2.48), (0.030, 1.84, 0.030), "bronze"),
        box((-3.418, -10.30, 1.62), (0.030, 1.84, 0.030), "bronze"),
        box((-3.418, -11.20, 2.05), (0.030, 0.030, 0.86), "bronze"),
        box((-3.418, -9.40, 2.05), (0.030, 0.030, 0.86), "bronze"),
    ]
    create_module(f"{PREFIX}entry_identity_plaque", parts, role="entry-identity", bevel=0.004)
    create_text_mesh(
        f"{PREFIX}entry_title",
        "CLOUD SHADOW",
        (-3.402, -10.30, 2.13),
        (1.0, 0.0, 0.0),
        "bronze",
        size=0.120,
    )
    create_text_mesh(
        f"{PREFIX}entry_subtitle",
        "SHADOW PUPPET GALLERY",
        (-3.401, -10.30, 1.92),
        (1.0, 0.0, 0.0),
        "cinnabar",
        size=0.043,
    )


def tune_central_spot():
    light = bpy.data.objects.get("CSG_LIGHT_center_spot")
    if light is None or light.type != "LIGHT" or light.data.type != "SPOT":
        raise RuntimeError("Missing authored central runtime spotlight")
    # The scroll supplies its own restrained material emission.  A broader,
    # softer pool separates the glass edge without recreating the former hot
    # halo above a figure's head.
    light.data.energy = 860.0
    light.data.spot_blend = 0.86
    light["centralCourtLightRevision"] = VERSION
    return {"name": light.name, "energy": light.data.energy, "blend": light.data.spot_blend}


def rebuild_collision(obj, center, size):
    old_mesh = obj.data if obj.type == "MESH" else None
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0, matrix=transform_for(center, size))
    mesh = bpy.data.meshes.new(f"{obj.name}_Mesh_R6_Central")
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(bpy.data.materials[MATERIAL_NAMES["proxy"]])
    obj.data = mesh
    obj.location = (0.0, 0.0, 0.0)
    obj.rotation_euler = (0.0, 0.0, 0.0)
    obj.scale = (1.0, 1.0, 1.0)
    obj.hide_render = True
    obj.display_type = "WIRE"
    obj["centralCollisionRevision"] = VERSION
    if old_mesh and old_mesh.users == 0:
        bpy.data.meshes.remove(old_mesh)


def update_collisions():
    updated = []
    for name, (center, size) in CENTRAL_COLLISIONS.items():
        obj = bpy.data.objects.get(name)
        if obj is None:
            raise RuntimeError(f"Missing central collision proxy: {name}")
        rebuild_collision(obj, center, size)
        updated.append(name)
    return updated


def transform_signature(objects):
    return tuple(
        (obj.name, tuple(round(float(value), 6) for row in obj.matrix_world for value in row))
        for obj in sorted(objects, key=lambda value: value.name)
    )


def validate_contract():
    if not bpy.data.filepath:
        raise RuntimeError("R6 central pass requires a saved stage")
    for collection_name in (ARCH_COLLECTION, HERO_COLLECTION, COLLISION_COLLECTION):
        if bpy.data.collections.get(collection_name) is None:
            raise RuntimeError(f"Missing canonical collection: {collection_name}")
    ensure_court_glass()
    missing = [name for name in MATERIAL_NAMES.values() if bpy.data.materials.get(name) is None]
    if missing:
        raise RuntimeError(f"Missing R6 central materials: {missing}")
    license_manifest = Path(bpy.data.filepath).resolve().parent / "asset-licenses.json"
    if not license_manifest.exists() or LICENSE_ID not in license_manifest.read_text(encoding="utf-8"):
        raise RuntimeError(f"Missing central-court license record {LICENSE_ID}")


def validate_created(anchors_before, semantics_before, lights_before):
    anchors_after = [obj for obj in bpy.data.objects if obj.name.startswith("ANCHOR_")]
    archived_puppets = sorted(
        (obj for obj in bpy.data.objects if obj.name.startswith(PUPPET_PREFIX)),
        key=lambda value: value.name,
    )
    semantics_after = {
        prefix: sum(obj.name.startswith(prefix) for obj in bpy.data.objects)
        for prefix in ("SPAWN_", "NAV_", "ZONE_", "ANCHOR_", "COLLISION_")
    }
    lights_after = sum(obj.type == "LIGHT" for obj in bpy.data.objects)
    if transform_signature(anchors_after) != anchors_before:
        raise RuntimeError("R6 central pass changed semantic anchors")
    if semantics_after != semantics_before:
        raise RuntimeError(f"R6 central pass changed semantic counts: {semantics_before} -> {semantics_after}")
    if lights_after != lights_before:
        raise RuntimeError(f"R6 central pass changed authored light count: {lights_before} -> {lights_after}")
    if not archived_puppets:
        raise RuntimeError("Central puppet source group disappeared instead of being archived")
    leaked_puppets = [
        obj.name
        for obj in archived_puppets
        if not bool(obj.get("runtimeExclude", False)) or not obj.hide_render
    ]
    if leaked_puppets:
        raise RuntimeError(f"Central puppet objects still participate in render/runtime: {leaked_puppets}")

    created = sorted(
        (
            obj
            for obj in bpy.data.objects
            if obj.type == "MESH" and obj.get("centralCourtRevision") == VERSION
        ),
        key=lambda value: value.name,
    )
    if len(created) != 5:
        raise RuntimeError(f"Expected five R6.1 central meshes, found {len(created)}")
    for obj in created:
        if obj.type != "MESH" or not obj.data.polygons or not obj.data.uv_layers:
            raise RuntimeError(f"Invalid R6 central mesh: {obj.name}")
        if any(abs(float(value) - 1.0) > 1e-5 for value in obj.scale):
            raise RuntimeError(f"Unapplied scale on {obj.name}")
    remaining_screens = sorted(obj.name for obj in bpy.data.objects if obj.name.startswith("CSG_HERO_shadow_screen_"))
    if remaining_screens:
        raise RuntimeError(f"Old central screens remain: {remaining_screens}")
    scroll = bpy.data.objects.get(f"{PREFIX}shadow_scroll")
    vitrine = bpy.data.objects.get(f"{PREFIX}court_vitrine")
    if scroll is None or scroll.get("runtimeAsset") != "hero":
        raise RuntimeError("R6.1 shadow scroll is missing from the Hero runtime asset")
    if bpy.data.collections[HERO_COLLECTION] not in scroll.users_collection:
        raise RuntimeError("R6.1 shadow scroll is not linked to the canonical Hero collection")
    if int(scroll.get("scrollHumanFigures", -1)) != 0:
        raise RuntimeError("R6.1 shadow scroll unexpectedly declares human figures")
    if vitrine is None or float(vitrine.dimensions.z) > 2.05 or float(vitrine.dimensions.y) > 2.05:
        raise RuntimeError(f"R6.1 central vitrine is not low/compact: {getattr(vitrine, 'dimensions', None)}")
    return created


def main():
    args = parse_args()
    validate_contract()
    anchors_before = transform_signature([obj for obj in bpy.data.objects if obj.name.startswith("ANCHOR_")])
    semantics_before = {
        prefix: sum(obj.name.startswith(prefix) for obj in bpy.data.objects)
        for prefix in ("SPAWN_", "NAV_", "ZONE_", "ANCHOR_", "COLLISION_")
    }
    lights_before = sum(obj.type == "LIGHT" for obj in bpy.data.objects)

    archived_puppets, archived_actions = archive_central_puppets()
    removed = remove_superseded()
    pruned_vertices = prune_old_entry_title()
    build_central_vitrine()
    build_shadow_scroll()
    build_entry_identity()
    collisions = update_collisions()
    central_spot = tune_central_spot()
    created = validate_created(anchors_before, semantics_before, lights_before)

    scene = bpy.context.scene
    scene["centralCourtRevision"] = VERSION
    scene["centralCourtScreens"] = "low conservation hood with double-sided shadow scroll"
    scene["centralCourtHumanFigures"] = 0
    scene["centralCourtEntryIdentity"] = "west-cheek wall plaque"
    if not args.no_save:
        bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath)

    report = {
        "version": VERSION,
        "source": str(Path(bpy.data.filepath).resolve()),
        "removed": removed,
        "archivedPuppets": archived_puppets,
        "archivedActions": archived_actions,
        "oldEntryTitleVerticesPruned": pruned_vertices,
        "created": [obj.name for obj in created],
        "updatedCollisions": collisions,
        "centralSpot": central_spot,
        "semanticCounts": semantics_before,
        "authoredLights": lights_before,
        "saved": not args.no_save,
    }
    print("CSG_R6_CENTRAL=" + json.dumps(report, ensure_ascii=False))


if __name__ == "__main__":
    main()
