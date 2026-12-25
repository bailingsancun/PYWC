"""One-time Blender bootstrap for the compact Cloud Shadow gallery.

Run only to create the first source file::

    blender --background --python tools/compact_gallery/bootstrap_scene.py

The script refuses to replace an existing source ``.blend`` or a non-pristine
scene unless ``--force`` is supplied.  Day-to-day MCP work must edit the saved
source file collection-by-collection; it must not rerun this bootstrap.
"""

from __future__ import annotations

import argparse
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector


SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from contract import (  # noqa: E402
    COLLECTIONS,
    PROJECT_SLUG,
    SLOT_TYPES,
    SPAWN_POSITION,
    ZONES,
    anchor_name,
    project_root,
    source_blend_path,
)


ROOT = project_root(__file__)
DEFAULT_OUTPUT = source_blend_path(ROOT)


def parse_args() -> argparse.Namespace:
    args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument(
        "--force",
        action="store_true",
        help="Allow replacing an existing target/non-pristine scene. Use deliberately.",
    )
    return parser.parse_args(args)


def three_position(value):
    """Convert Three.js x/y/z into Blender x/y/z."""

    x, y, z = value
    return (x, -z, y)


def three_dimensions(value):
    x, y, z = value
    return (x, z, y)


def is_pristine_startup_scene() -> bool:
    names = {obj.name for obj in bpy.data.objects}
    return not names or names.issubset({"Cube", "Camera", "Light"})


def prepare_empty_scene(force: bool, output: Path) -> None:
    if output.exists() and not force:
        raise RuntimeError(
            f"Refusing to replace existing source file: {output}. "
            "Open it and edit a single collection through MCP instead."
        )
    if not is_pristine_startup_scene() and not force:
        raise RuntimeError(
            "Refusing to clear a non-pristine Blender scene. Rerun from a new "
            "startup file, or pass --force only if replacement is intentional."
        )
    # This is the only compact-gallery script allowed to reset a scene.
    bpy.ops.wm.read_factory_settings(use_empty=True)


def create_collection(name: str):
    collection = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(collection)
    return collection


def move_to_collection(obj, collection):
    for current in list(obj.users_collection):
        current.objects.unlink(obj)
    collection.objects.link(obj)
    return obj


def set_material_alpha_mode(material, alpha: float) -> None:
    if alpha >= 1.0:
        return
    if hasattr(material, "surface_render_method"):
        try:
            material.surface_render_method = "DITHERED"
        except (TypeError, ValueError):
            pass
    if hasattr(material, "blend_method"):
        try:
            material.blend_method = "BLEND"
        except (TypeError, ValueError):
            pass
    material.diffuse_color = (*material.diffuse_color[:3], alpha)


def material(name, color, roughness, metallic=0.0, alpha=1.0, emission=None):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.diffuse_color = (*color, alpha)
    shader = mat.node_tree.nodes.get("Principled BSDF")
    if shader:
        shader.inputs["Base Color"].default_value = (*color, alpha)
        shader.inputs["Roughness"].default_value = roughness
        shader.inputs["Metallic"].default_value = metallic
        shader.inputs["Alpha"].default_value = alpha
        if emission:
            for key in ("Emission Color", "Emission"):
                if key in shader.inputs:
                    shader.inputs[key].default_value = (*emission[0], 1.0)
            if "Emission Strength" in shader.inputs:
                shader.inputs["Emission Strength"].default_value = emission[1]
    set_material_alpha_mode(mat, alpha)
    return mat


def build_materials():
    return {
        "wall": material("CSG_MAT_Warm_Mineral_Wall", (0.52, 0.49, 0.43), 0.82),
        "stone": material("CSG_MAT_Dark_Honed_Stone", (0.055, 0.06, 0.058), 0.46),
        "wood": material("CSG_MAT_Deep_Walnut", (0.115, 0.065, 0.038), 0.62),
        "paper": material("CSG_MAT_Rice_Paper", (0.86, 0.77, 0.60), 0.72, alpha=0.72),
        "leather": material("CSG_MAT_Translucent_Leather", (0.48, 0.15, 0.055), 0.58, alpha=0.92),
        "brass": material("CSG_MAT_Warm_Brass", (0.36, 0.19, 0.075), 0.34, metallic=0.78),
        "glass": material("CSG_MAT_Low_Reflection_Glass", (0.12, 0.16, 0.15), 0.18, alpha=0.16),
        "teal": material(
            "CSG_MAT_Digital_Teal_Glow",
            (0.025, 0.32, 0.30),
            0.32,
            emission=((0.03, 0.62, 0.56), 2.2),
        ),
        "semantic": material("CSG_MAT_Runtime_Semantic_Invisible", (0.0, 0.0, 0.0), 1.0, alpha=0.0),
    }


def assign(obj, mat):
    if getattr(obj, "data", None) and hasattr(obj.data, "materials"):
        obj.data.materials.clear()
        obj.data.materials.append(mat)


def add_bevel(obj, width=0.012, segments=2):
    if width <= 0:
        return
    bevel = obj.modifiers.new("CSG_NonDestructive_Bevel", "BEVEL")
    bevel.width = width
    bevel.segments = segments


def add_box(name, pos, size, mat, collection, yaw=0.0, bevel=0.012, extras=None):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=three_position(pos))
    obj = bpy.context.active_object
    obj.name = name
    obj.data.name = f"{name}_Mesh"
    obj.dimensions = three_dimensions(size)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.rotation_euler[2] = yaw
    assign(obj, mat)
    add_bevel(obj, bevel, 3 if width_is_furniture(bevel) else 2)
    if extras:
        for key, value in extras.items():
            obj[key] = value
    return move_to_collection(obj, collection)


def width_is_furniture(width):
    return width >= 0.008


def add_cylinder(name, pos, radius, height, mat, collection, vertices=48, extras=None):
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=vertices,
        radius=radius,
        depth=height,
        location=three_position(pos),
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.data.name = f"{name}_Mesh"
    assign(obj, mat)
    add_bevel(obj, 0.008, 2)
    if extras:
        for key, value in extras.items():
            obj[key] = value
    return move_to_collection(obj, collection)


def add_sphere(name, pos, radius, mat, collection, scale=(1.0, 1.0, 1.0)):
    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=24,
        ring_count=12,
        radius=radius,
        location=three_position(pos),
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = (scale[0], scale[2], scale[1])
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    assign(obj, mat)
    return move_to_collection(obj, collection)


def add_empty(name, pos, collection, yaw=0.0, extras=None, size=0.35):
    obj = bpy.data.objects.new(name, None)
    obj.empty_display_type = "ARROWS"
    obj.empty_display_size = size
    obj.location = three_position(pos)
    obj.rotation_euler[2] = yaw
    if extras:
        for key, value in extras.items():
            obj[key] = value
    collection.objects.link(obj)
    return obj


def forward_vector(yaw):
    return Vector((math.sin(yaw), 0.0, math.cos(yaw)))


def yaw_to_face(pos, target=(0.0, 0.0, 0.0)):
    return math.atan2(target[0] - pos[0], target[2] - pos[2])


def add_semantic_box(name, pos, size, collection, semantic_mat, extras=None, yaw=0.0):
    obj = add_box(name, pos, size, semantic_mat, collection, yaw=yaw, bevel=0.0, extras=extras)
    obj.display_type = "WIRE"
    obj.show_in_front = True
    obj["runtimeHidden"] = True
    return obj


def setup_scene():
    scene = bpy.context.scene
    scene.name = "Cloud Shadow Compact Gallery V1"
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    try:
        scene.render.engine = "BLENDER_EEVEE_NEXT"
    except (TypeError, ValueError):
        scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 1600
    scene.render.resolution_y = 900
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.film_transparent = False
    scene.render.fps = 24
    scene.frame_start = 1
    scene.frame_end = 360
    try:
        scene.view_settings.look = "AgX - Medium High Contrast"
    except (TypeError, ValueError):
        pass
    world = bpy.data.worlds.new("CSG_World_Warm_Dark")
    world.use_nodes = True
    background = world.node_tree.nodes.get("Background")
    if background:
        background.inputs["Color"].default_value = (0.018, 0.021, 0.019, 1.0)
        background.inputs["Strength"].default_value = 0.22
    scene.world = world
    scene["assetId"] = PROJECT_SLUG
    scene["contractVersion"] = 1
    scene["threeJsCoordinateConvention"] = "Blender(x,-z,y) -> Three.js(x,y,z)"


def build_contract(collections, mats):
    contract = collections["CSG_00_Contract"]
    add_empty(
        "SPAWN_main_entry",
        SPAWN_POSITION,
        contract,
        yaw=0.0,
        extras={"yaw": 0.0, "pitch": -0.04, "navType": "spawn"},
    )
    add_empty(
        "NAV_court",
        (0.0, 1.65, 5.0),
        contract,
        yaw=0.0,
        extras={"yaw": 0.0, "pitch": -0.04, "navType": "central"},
    )
    for zone in ZONES:
        add_empty(
            f"NAV_{zone.anchor_prefix}",
            zone.nav_position,
            contract,
            yaw=zone.nav_yaw,
            extras={
                "yaw": zone.nav_yaw,
                "pitch": -0.04,
                "navType": "zone",
                "zoneId": zone.id,
            },
        )
        add_semantic_box(
            f"ZONE_{zone.id.replace('-', '_')}",
            zone.center,
            zone.size,
            contract,
            mats["semantic"],
            extras={
                "zoneId": zone.id,
                "preloadRadius": 10.0,
                "activeRadius": 7.0,
                "releaseRadius": 13.0,
            },
        )


def build_architecture(collections, mats):
    arch = collections["CSG_10_Architecture"]
    add_box("CSG_Arch_Floor_Slab", (0, -0.10, 0), (31.0, 0.20, 25.0), mats["stone"], arch, bevel=0.0)
    add_box("CSG_Arch_Ceiling_Slab", (0, 5.30, 0), (31.0, 0.20, 25.0), mats["wall"], arch, bevel=0.0)
    add_box("CSG_Arch_Wall_Back", (0, 2.60, -12.40), (31.0, 5.20, 0.22), mats["wall"], arch, bevel=0.018)
    add_box("CSG_Arch_Wall_West", (-15.40, 2.60, 0), (0.22, 5.20, 25.0), mats["wall"], arch, bevel=0.018)
    add_box("CSG_Arch_Wall_East", (15.40, 2.60, 0), (0.22, 5.20, 25.0), mats["wall"], arch, bevel=0.018)
    add_box("CSG_Arch_Entry_Wall_Left", (-8.55, 2.60, 12.40), (13.9, 5.20, 0.22), mats["wood"], arch, bevel=0.018)
    add_box("CSG_Arch_Entry_Wall_Right", (8.55, 2.60, 12.40), (13.9, 5.20, 0.22), mats["wood"], arch, bevel=0.018)
    add_box("CSG_Arch_Entry_Header", (0, 4.20, 12.40), (3.2, 2.0, 0.22), mats["wood"], arch, bevel=0.012)
    add_box("CSG_Arch_Entry_Compression_Ceiling", (0, 3.18, 10.55), (7.4, 0.18, 3.7), mats["wood"], arch, bevel=0.012)
    add_box("CSG_Arch_Entry_Title_Wall", (-4.65, 1.55, 9.65), (0.22, 3.10, 3.8), mats["wood"], arch, bevel=0.016)
    add_box("CSG_Arch_Entry_Light_Reveal", (-4.48, 1.55, 9.65), (0.025, 2.55, 2.9), mats["teal"], arch, bevel=0.002)

    # Six restrained feature walls establish exhibit bays without creating six rooms.
    for zone in ZONES:
        side = -1 if zone.center[0] < 0 else 1
        x = 14.55 * side
        zone_key = zone.anchor_prefix.title().replace("_", "")
        add_box(
            f"CSG_Arch_{zone_key}_Feature_Wall",
            (x, 2.15, zone.center[2]),
            (0.28, 4.10, 4.9),
            mats["wood" if zone.id in {"origin", "craft", "characters"} else "wall"],
            arch,
            bevel=0.018,
        )
        add_box(
            f"CSG_Arch_{zone_key}_Wayfinding_Line",
            (x - side * 0.17, 0.12, zone.center[2]),
            (0.03, 0.04, 3.8),
            mats["teal" if zone.id == "ai-lab" else "brass"],
            arch,
            bevel=0.002,
        )

    # Central rice-paper light curtain remains in Shell so the gallery has a
    # focal point even when Hero fails to load.
    add_cylinder("CSG_Central_Walnut_Base", (0, 0.28, 0), 2.15, 0.56, mats["wood"], arch, vertices=64)
    layer_specs = (
        (-0.48, -0.30, 3.9, 3.55),
        (-0.30, -0.18, 4.3, 3.75),
        (-0.12, -0.06, 4.6, 3.92),
        (0.10, 0.07, 4.65, 4.02),
        (0.30, 0.19, 4.3, 3.78),
        (0.50, 0.31, 3.9, 3.55),
    )
    for index, (z, yaw, width, height) in enumerate(layer_specs, 1):
        add_box(
            f"CSG_Central_Rice_Paper_Layer_{index:02d}",
            (0, 0.58 + height / 2, z),
            (width, height, 0.025),
            mats["paper"],
            arch,
            yaw=yaw,
            bevel=0.004,
        )
    add_box("CSG_Central_Glow_Line", (0, 0.59, 0), (3.8, 0.025, 0.08), mats["teal"], arch, bevel=0.003)


CARRIER_LAYOUT = {
    "origin": (
        (-14.15, 1.70, 7.75, math.pi / 2, "wall"),
        (-14.15, 1.70, 5.15, math.pi / 2, "wall"),
        (-10.7, 1.40, 9.65, math.pi, "vitrine"),
        (-8.1, 1.70, 8.15, yaw_to_face((-8.1, 0, 8.15)), "media"),
    ),
    "regions": (
        (-14.15, 1.45, 1.55, math.pi / 2, "map"),
        (-14.15, 1.70, -1.25, math.pi / 2, "wall"),
        (-10.5, 1.35, 2.45, yaw_to_face((-10.5, 0, 2.45)), "vitrine"),
        (-9.0, 1.70, -2.45, yaw_to_face((-9.0, 0, -2.45)), "media"),
    ),
    "craft": (
        (-14.15, 1.45, -4.75, math.pi / 2, "process"),
        (-14.15, 1.35, -7.70, math.pi / 2, "tools"),
        (-10.6, 1.35, -9.65, 0.0, "vitrine"),
        (-8.0, 1.70, -8.15, yaw_to_face((-8.0, 0, -8.15)), "media"),
    ),
    "characters": (
        (14.15, 1.55, -7.70, -math.pi / 2, "hero"),
        (14.15, 1.55, -4.85, -math.pi / 2, "hero"),
        (10.6, 1.65, -9.65, 0.0, "catalog"),
        (8.0, 1.70, -8.15, yaw_to_face((8.0, 0, -8.15)), "media"),
    ),
    "heritage": (
        (14.15, 1.70, -1.45, -math.pi / 2, "portrait"),
        (14.15, 1.70, 1.15, -math.pi / 2, "archive"),
        (10.5, 1.35, -2.45, yaw_to_face((10.5, 0, -2.45)), "vitrine"),
        (9.0, 1.70, 2.45, yaw_to_face((9.0, 0, 2.45)), "media"),
    ),
    "ai-lab": (
        (14.15, 1.40, 7.55, -math.pi / 2, "station"),
        (14.15, 1.70, 4.85, -math.pi / 2, "wall"),
        (10.6, 1.45, 9.65, math.pi, "showcase"),
        (8.1, 1.70, 8.15, yaw_to_face((8.1, 0, 8.15)), "media"),
    ),
}


def add_carrier(name, anchor_pos, yaw, kind, collection, mats):
    forward = forward_vector(yaw)
    x, anchor_y, z = anchor_pos
    rear = (x - forward.x * 0.10, anchor_y, z - forward.z * 0.10)
    accent = mats["teal"] if name.startswith("AI") else mats["brass"]
    if kind in {"wall", "media", "portrait", "archive", "catalog", "hero"}:
        width = 2.25 if kind != "media" else 2.6
        height = 1.35 if kind != "hero" else 1.65
        add_box(f"CSG_Carrier_{name}_Panel", rear, (width, height, 0.14), mats["wood"], collection, yaw=yaw, bevel=0.008)
        add_box(
            f"CSG_Carrier_{name}_Inset",
            (x + forward.x * 0.005, anchor_y, z + forward.z * 0.005),
            (width - 0.12, height - 0.12, 0.025),
            mats["paper"] if kind not in {"media", "hero"} else mats["teal" if kind == "media" else "glass"],
            collection,
            yaw=yaw,
            bevel=0.003,
        )
        add_box(f"CSG_Carrier_{name}_Accent", (x, anchor_y - height / 2 - 0.035, z), (width, 0.025, 0.035), accent, collection, yaw=yaw, bevel=0.002)
    elif kind in {"vitrine", "map", "process", "tools", "station", "showcase"}:
        width = 2.2 if kind not in {"map", "process"} else 2.6
        add_box(f"CSG_Carrier_{name}_Base", (x, 0.42, z), (width, 0.84, 0.92), mats["wood"], collection, yaw=yaw, bevel=0.016)
        add_box(f"CSG_Carrier_{name}_Top", (x, 0.88, z), (width + 0.08, 0.08, 1.0), mats["stone"], collection, yaw=yaw, bevel=0.008)
        add_box(
            f"CSG_Carrier_{name}_Display",
            (x, 1.28, z),
            (width - 0.18, 0.70, 0.78),
            mats["glass"] if kind in {"vitrine", "showcase"} else mats["paper"],
            collection,
            yaw=yaw,
            bevel=0.006,
        )


def build_carriers(collections, mats):
    carriers = collections["CSG_20_Exhibit_Carriers"]
    contract = collections["CSG_00_Contract"]
    for zone in ZONES:
        placements = CARRIER_LAYOUT[zone.id]
        for index, (slot, placement) in enumerate(zip(zone.slots, placements), 1):
            x, y, z, yaw, kind = placement
            carrier_key = f"{zone.anchor_prefix.title()}_{slot.title()}_{index:02d}".replace("-", "_")
            add_carrier(carrier_key, (x, y, z), yaw, kind, carriers, mats)
            add_empty(
                anchor_name(zone, slot),
                (x, y, z),
                contract,
                yaw=yaw,
                extras={
                    "zoneId": zone.id,
                    "slotType": SLOT_TYPES[zone.id][slot],
                    "slotIndex": index,
                    "contentGroup": f"{zone.id}:{slot}",
                    "interactionRadius": 2.8 if kind in {"media", "station"} else 2.4,
                },
                size=0.22,
            )


def parent_keep_transform(child, parent):
    child.parent = parent
    child.matrix_parent_inverse = parent.matrix_world.inverted()


def add_puppet(name, pos, scale, collection, mats, parent=None, mobile_exclude=False):
    x, y, z = pos
    head = add_sphere(f"{name}_Head", (x, y + 0.72 * scale, z), 0.18 * scale, mats["leather"], collection, scale=(0.82, 1.08, 0.45))
    torso = add_box(f"{name}_Torso", (x, y + 0.28 * scale, z), (0.34 * scale, 0.70 * scale, 0.07 * scale), mats["leather"], collection, bevel=0.01)
    skirt = add_box(f"{name}_Costume", (x, y - 0.17 * scale, z), (0.56 * scale, 0.38 * scale, 0.065 * scale), mats["leather"], collection, bevel=0.015)
    parts = [head, torso, skirt]
    for side in (-1, 1):
        arm = add_box(
            f"{name}_Arm_{'L' if side < 0 else 'R'}",
            (x + side * 0.30 * scale, y + 0.32 * scale, z),
            (0.30 * scale, 0.08 * scale, 0.055 * scale),
            mats["leather"],
            collection,
            yaw=side * 0.28,
            bevel=0.008,
        )
        rod = add_box(
            f"{name}_Control_Rod_{'L' if side < 0 else 'R'}",
            (x + side * 0.44 * scale, y - 0.26 * scale, z + 0.035),
            (0.018 * scale, 1.05 * scale, 0.018 * scale),
            mats["brass"],
            collection,
            bevel=0.002,
        )
        parts.extend([arm, rod])
    for part in parts:
        part["runtimeAsset"] = "hero"
        if mobile_exclude:
            part["mobileExclude"] = True
        if parent:
            parent_keep_transform(part, parent)
    return parts


def build_hero_assets(collections, mats):
    hero = collections["CSG_30_Hero_Assets"]
    animation = collections["CSG_70_Animation"]
    # Three softly moving silhouettes behind the central paper curtain.
    for index, (x, scale, phase) in enumerate(((-0.95, 1.18, -0.045), (0.0, 1.35, 0.0), (0.95, 1.08, 0.045)), 1):
        root = add_empty(f"CSG_Central_Puppet_Rig_{index:02d}", (0, 0, 0), animation, size=0.18)
        root["runtimeAsset"] = "hero"
        add_puppet(f"CSG_Central_Puppet_{index:02d}", (x, 2.02, 0.12), scale, hero, mats, parent=root)
        root.rotation_euler[2] = phase
        root.keyframe_insert(data_path="rotation_euler", frame=1, index=2)
        root.rotation_euler[2] = -phase
        root.keyframe_insert(data_path="rotation_euler", frame=180, index=2)
        root.rotation_euler[2] = phase
        root.keyframe_insert(data_path="rotation_euler", frame=360, index=2)
        if root.animation_data and root.animation_data.action:
            root.animation_data.action.name = f"CSG_Central_Puppet_Loop_{index:02d}"

    # Five representative character silhouettes in the Characters bay.
    for index, z in enumerate((-8.1, -7.0, -5.9, -4.8, -3.7), 1):
        position = (13.72, 1.55, z)
        root = add_empty(f"CSG_Character_Hero_Root_{index:02d}", position, hero, size=0.12)
        root["runtimeAsset"] = "hero"
        if index in {2, 4}:
            root["mobileExclude"] = True
        add_puppet(
            f"CSG_Character_Hero_{index:02d}",
            position,
            0.72,
            hero,
            mats,
            parent=root,
            mobile_exclude=index in {2, 4},
        )
        # Flat leather silhouettes on the east wall face the central aisle.
        root.rotation_euler[2] = -math.pi / 2


def build_props(collections, mats):
    props = collections["CSG_40_Props"]
    # Craft tools: intentionally simple placeholders to be replaced with authored assets.
    for index, z in enumerate((-7.9, -7.65, -7.4, -7.15), 1):
        tool = add_box(f"CSG_Prop_Craft_Knife_{index:02d}", (-13.72, 1.12, z), (0.035, 0.42, 0.045), mats["brass"], props, yaw=0.18 * index, bevel=0.003)
        tool["licenseAssetId"] = "self-authored-bootstrap"
    for index, z in enumerate((-6.85, -6.55), 1):
        punch = add_cylinder(f"CSG_Prop_Craft_Punch_{index:02d}", (-13.72, 1.12, z), 0.035, 0.38, mats["brass"], props, vertices=20)
        punch["licenseAssetId"] = "self-authored-bootstrap"
    add_box("CSG_Prop_Craft_Leather_Sheet", (-13.72, 1.03, -5.95), (0.72, 0.035, 0.48), mats["leather"], props, yaw=0.08, bevel=0.004)
    add_cylinder("CSG_Prop_Craft_Pigment_Dish", (-13.72, 1.08, -5.45), 0.16, 0.055, mats["teal"], props, vertices=32)
    # At most two fixed resting groups.
    add_box("CSG_Prop_Bench_West", (-6.0, 0.31, 2.9), (2.1, 0.54, 0.62), mats["wood"], props, yaw=-0.12, bevel=0.022)
    add_box("CSG_Prop_Bench_East", (6.0, 0.31, -2.9), (2.1, 0.54, 0.62), mats["wood"], props, yaw=-0.12, bevel=0.022)


def build_collisions(collections, mats):
    collision = collections["CSG_50_Collision"]
    boxes = [
        ("Entry_Left", (-8.55, 1.6, 12.4), (13.9, 3.2, 0.22), 0.0),
        ("Entry_Right", (8.55, 1.6, 12.4), (13.9, 3.2, 0.22), 0.0),
        ("Back_Wall", (0, 1.6, -12.4), (31.0, 3.2, 0.22), 0.0),
        ("West_Wall", (-15.4, 1.6, 0), (0.22, 3.2, 25.0), 0.0),
        ("East_Wall", (15.4, 1.6, 0), (0.22, 3.2, 25.0), 0.0),
        ("Entry_Title", (-4.65, 1.55, 9.65), (0.22, 3.1, 3.8), 0.0),
        ("Central_NW", (-1.05, 0.4, -1.05), (2.1, 0.8, 2.1), 0.0),
        ("Central_NE", (1.05, 0.4, -1.05), (2.1, 0.8, 2.1), 0.0),
        ("Central_SW", (-1.05, 0.4, 1.05), (2.1, 0.8, 2.1), 0.0),
        ("Central_SE", (1.05, 0.4, 1.05), (2.1, 0.8, 2.1), 0.0),
        ("Origin_Primary", (-10.7, 0.6, 9.65), (2.35, 1.2, 1.05), math.pi),
        ("Regions_Primary", (-10.5, 0.6, 2.45), (2.35, 1.2, 1.05), yaw_to_face((-10.5, 0, 2.45))),
        ("Craft_Primary", (-10.6, 0.6, -9.65), (2.35, 1.2, 1.05), 0.0),
        ("Characters_Primary", (10.6, 0.6, -9.65), (2.35, 1.2, 1.05), 0.0),
        ("Heritage_Primary", (10.5, 0.6, -2.45), (2.35, 1.2, 1.05), yaw_to_face((10.5, 0, -2.45))),
        ("AI_Primary", (10.6, 0.6, 9.65), (2.35, 1.2, 1.05), math.pi),
        ("Origin_Secondary", (-8.1, 0.8, 8.15), (2.7, 1.6, 0.3), yaw_to_face((-8.1, 0, 8.15))),
        ("Regions_Secondary", (-9.0, 0.8, -2.45), (2.7, 1.6, 0.3), yaw_to_face((-9.0, 0, -2.45))),
        ("Craft_Secondary", (-8.0, 0.8, -8.15), (2.7, 1.6, 0.3), yaw_to_face((-8.0, 0, -8.15))),
        ("Characters_Secondary", (8.0, 0.8, -8.15), (2.7, 1.6, 0.3), yaw_to_face((8.0, 0, -8.15))),
        ("Heritage_Secondary", (9.0, 0.8, 2.45), (2.7, 1.6, 0.3), yaw_to_face((9.0, 0, 2.45))),
        ("AI_Secondary", (8.1, 0.8, 8.15), (2.7, 1.6, 0.3), yaw_to_face((8.1, 0, 8.15))),
        ("Bench_West", (-6.0, 0.35, 2.9), (2.2, 0.7, 0.72), -0.12),
        ("Bench_East", (6.0, 0.35, -2.9), (2.2, 0.7, 0.72), -0.12),
    ]
    for index, (suffix, pos, size, yaw) in enumerate(boxes, 1):
        add_semantic_box(
            f"COLLISION_{index:02d}_{suffix}",
            pos,
            size,
            collision,
            mats["semantic"],
            yaw=yaw,
            extras={"collisionType": "box", "playerRadius": 0.45},
        )


def point_object_at(obj, target):
    direction = Vector(three_position(target)) - obj.location
    obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def add_light(name, light_type, pos, collection, energy, color, target=None, **settings):
    data = bpy.data.lights.new(name=f"{name}_Data", type=light_type)
    data.energy = energy
    data.color = color
    for key, value in settings.items():
        if hasattr(data, key):
            setattr(data, key, value)
    obj = bpy.data.objects.new(name, data)
    obj.location = three_position(pos)
    collection.objects.link(obj)
    if target:
        point_object_at(obj, target)
    return obj


def build_lighting(collections):
    lights = collections["CSG_60_Lighting"]
    sun = add_light("CSG_Light_Main_Directional", "SUN", (4, 8, 6), lights, 2.0, (1.0, 0.78, 0.58), target=(0, 0, 0), angle=0.18)
    sun["desktopShadowMapSize"] = 2048
    sun["mobileShadowMapSize"] = 1024
    spots = [
        ("Central", (0, 4.9, 3.3), (0, 1.8, 0), 950, (1.0, 0.69, 0.44)),
        ("Origin", (-9.5, 4.6, 6.0), (-12.5, 1.2, 6.0), 560, (1.0, 0.76, 0.55)),
        ("Regions", (-9.5, 4.6, 0.0), (-12.5, 1.2, 0.0), 500, (0.70, 0.88, 0.82)),
        ("Craft", (-9.5, 4.6, -6.0), (-12.5, 1.2, -6.0), 560, (1.0, 0.72, 0.48)),
        ("Characters", (9.5, 4.6, -6.0), (12.5, 1.3, -6.0), 590, (1.0, 0.65, 0.42)),
        ("Heritage", (9.5, 4.6, 0.0), (12.5, 1.3, 0.0), 500, (1.0, 0.78, 0.58)),
        ("AI", (9.5, 4.6, 6.0), (12.5, 1.2, 6.0), 480, (0.35, 0.90, 0.82)),
    ]
    for suffix, pos, target, energy, color in spots:
        light = add_light(
            f"CSG_Light_Spot_{suffix}",
            "SPOT",
            pos,
            lights,
            energy,
            color,
            target=target,
            spot_size=math.radians(58),
            spot_blend=0.62,
        )
        light.data.use_shadow = False


def add_camera(name, pos, target, collection, lens=27):
    data = bpy.data.cameras.new(f"{name}_Data")
    data.lens = lens
    data.sensor_width = 36
    obj = bpy.data.objects.new(name, data)
    obj.location = three_position(pos)
    collection.objects.link(obj)
    point_object_at(obj, target)
    obj["qaOnly"] = True
    return obj


def build_qa_cameras(collections):
    qa = collections["CSG_90_QA"]
    cameras = [
        ("Entry", (0, 1.72, 11.2), (0, 2.0, 0), 25),
        ("Central_South", (0, 1.8, 7.0), (0, 2.0, 0), 28),
        ("Central_North", (0, 1.8, -7.0), (0, 2.0, 0), 28),
    ]
    for zone in ZONES:
        x, _, z = zone.nav_position
        cameras.append((zone.anchor_prefix.title(), (x, 1.75, z), zone.center, 30))
    for suffix, pos, target, lens in cameras:
        camera = add_camera(f"QA_Camera_{suffix}", pos, target, qa, lens=lens)
        if bpy.context.scene.camera is None:
            bpy.context.scene.camera = camera


def main():
    args = parse_args()
    output = args.output.resolve()
    prepare_empty_scene(args.force, output)
    setup_scene()
    collections = {name: create_collection(name) for name in COLLECTIONS}
    mats = build_materials()
    build_contract(collections, mats)
    build_architecture(collections, mats)
    build_carriers(collections, mats)
    build_hero_assets(collections, mats)
    build_props(collections, mats)
    build_collisions(collections, mats)
    build_lighting(collections)
    build_qa_cameras(collections)
    output.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(output), check_existing=False)
    print(f"COMPACT_GALLERY_SOURCE={output}")
    print("COMPACT_GALLERY_COUNTS=SPAWN:1,NAV:7,ZONE:6,ANCHOR:24,COLLISION:24,QA_CAMERA:9")


if __name__ == "__main__":
    main()
