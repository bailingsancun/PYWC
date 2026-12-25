"""Author and bake the compact gallery's indoor museum lighting.

This is an idempotent, scoped production pass.  It owns only objects named
``CSG_L3_*`` inside ``CSG_60_Lighting`` and the shell light-map material/image
datablocks tagged with ``csgLightmapOwner == 'lighting-v1'``.  It never clears
the scene and it preserves all semantic nodes.

The runtime uses a hybrid lighting model:

* a small COMPAT glTF light rig supplies moving-object highlights;
* authored AREA/SPOT lights marked ``runtimeExclude`` are used by Cycles only;
* their diffuse direct/indirect result is baked into a single shell atlas;
* visible rails, spot housings, lenses and cove strips are exported as meshes.

Examples::

    blender -b cloud-shadow-compact-gallery-v1.blend \
      --python tools/compact_gallery/refine_baked_lighting.py -- --stage rig

    blender -b cloud-shadow-compact-gallery-v1.blend \
      --python tools/compact_gallery/refine_baked_lighting.py -- \
      --stage all --quality final
"""

from __future__ import annotations

import argparse
import math
import shutil
import sys
from datetime import datetime
from pathlib import Path

import bpy
from mathutils import Vector


SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from contract import project_root, source_blend_path  # noqa: E402


ROOT = project_root(__file__)
SOURCE = source_blend_path(ROOT)
SOURCE_DIR = SOURCE.parent
BAKED_DIR = SOURCE_DIR / "textures" / "baked"
SNAPSHOT_DIR = SOURCE_DIR / "snapshots"

LIGHTING_COLLECTION = "CSG_60_Lighting"
ARCHITECTURE_COLLECTION = "CSG_10_Architecture"
OWNER = "lighting-v1"
OBJECT_PREFIX = "CSG_L3_"
LIGHTMAP_UV = "CSG_LIGHTMAP_UV"
MATERIAL_SUFFIX = "__CSG_LM_SHELL"
BAKE_NODE = "CSG_LIGHTMAP_BAKE_TARGET"
FINAL_ATLAS_NAME = "CSG_BAKED_shell_light_2k"
FINAL_ATLAS_FILENAME = "csg_baked_shell_light_UASTC_2k.png"

# Large diffuse surfaces carry the baked atlas. Small metal trims, luminous
# diffusers and transparent paper retain the shared live PBR palette. This
# avoids duplicating every palette material merely because a joined module has
# a few accent faces, keeping the authored scene below its 24-material budget.
BAKED_BASE_MATERIALS = {
    "CSG_MAT_warm_mineral_plaster",
    "CSG_MAT_warm_gallery_plaster",
    "CSG_MAT_dark_honed_stone",
    "CSG_MAT_deep_walnut",
    "CSG_MAT_graphite_acoustic_felt",
}

QUALITY = {
    "preview": {"size": 512, "samples": 24, "bounces": 3, "margin": 8},
    "final": {"size": 2048, "samples": 160, "bounces": 6, "margin": 24},
}

# R5 furniture sits inside the wall display line. These three bays therefore
# need dedicated aim points instead of the generic x=±13 m wall target used by
# the flatter Regions/Heritage/AI carriers. Values are shared by visible lamp
# hardware and Cycles bake lights so their authored directions never diverge.
SPOT_TARGET_OVERRIDES = {
    "origin": {"x": -9.58, "y_scale": 0.72, "z": (0.95, 1.30, 0.95)},
    "craft": {"x": -9.72, "y_scale": 0.78, "z": (1.25, 0.92, 1.25)},
    "characters": {"x": 9.72, "y_scale": 0.88, "z": (1.35, 1.95, 1.35)},
}

RUNTIME_SPOT_TARGETS = {
    "CSG_LIGHT_origin_spot": (-9.58, -6.0, 1.10),
    "CSG_LIGHT_craft_spot": (-9.72, 6.0, 1.18),
    "CSG_LIGHT_characters_spot": (9.72, 6.0, 1.62),
}


def parse_args() -> argparse.Namespace:
    args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--stage", choices=("rig", "bake", "all"), default="all")
    parser.add_argument("--quality", choices=tuple(QUALITY), default="final")
    parser.add_argument("--atlas-size", type=int, choices=(256, 512, 1024, 2048), default=None)
    parser.add_argument("--samples", type=int, default=None)
    parser.add_argument("--device", choices=("auto", "optix", "cpu"), default="auto")
    parser.add_argument("--no-snapshot", action="store_true")
    parser.add_argument("--no-save", action="store_true")
    return parser.parse_args(args)


def get_collection(name: str):
    collection = bpy.data.collections.get(name)
    if collection is None:
        raise RuntimeError(f"Missing required collection {name}")
    return collection


def ensure_object_mode():
    if bpy.context.object and bpy.context.object.mode != "OBJECT":
        bpy.ops.object.mode_set(mode="OBJECT")
    bpy.ops.object.select_all(action="DESELECT")


def remove_owned_objects():
    ensure_object_mode()
    for obj in list(bpy.data.objects):
        if obj.name.startswith(OBJECT_PREFIX) or obj.get("csgLightingOwner") == OWNER:
            bpy.data.objects.remove(obj, do_unlink=True)


def material(name: str):
    result = bpy.data.materials.get(name)
    if result is None:
        raise RuntimeError(f"Lighting rig requires existing palette material {name}")
    return result


def configure_finish_materials():
    """Keep luminous paper readable at the approved R5 exposure."""

    backlit = material("CSG_MAT_backlit_paper")
    backlit.use_nodes = True
    shader = backlit.node_tree.nodes.get("Principled BSDF")
    if shader is None:
        raise RuntimeError("Backlit paper material has no Principled BSDF")
    strength = shader.inputs.get("Emission Strength")
    if strength is not None:
        strength.default_value = 0.82
    for light_name, target in RUNTIME_SPOT_TARGETS.items():
        light = bpy.data.objects.get(light_name)
        if light is None or light.type != "LIGHT" or light.data.type != "SPOT":
            raise RuntimeError(f"Missing established runtime spot light {light_name}")
        direction = Vector(target) - light.location
        if direction.length <= 1e-6:
            raise RuntimeError(f"Invalid runtime spot target for {light_name}")
        light.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene["csgFinishCalibration"] = "r5-readable-lightboxes"


def spot_target(zone: str, side: int, y: float, dy: float, head_index: int):
    override = SPOT_TARGET_OVERRIDES.get(zone)
    if override:
        return (
            float(override["x"]),
            y + dy * float(override["y_scale"]),
            float(override["z"][head_index - 1]),
        )
    return (13.0 * side, y + dy * 0.48, 1.55 if head_index != 2 else 2.2)


def tag_runtime_mesh(obj):
    obj["csgLightingOwner"] = OWNER
    obj["runtimeAsset"] = "shell"
    obj["lightingRole"] = "luminaire"


def add_box(name, location, scale, mat, bevel=0.01):
    bpy.ops.mesh.primitive_cube_add(location=location)
    obj = bpy.context.object
    obj.name = name
    obj.scale = (scale[0] / 2, scale[1] / 2, scale[2] / 2)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        modifier = obj.modifiers.new("CSG precision bevel", "BEVEL")
        modifier.width = bevel
        modifier.segments = 2
        modifier.limit_method = "ANGLE"
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=modifier.name)
    obj.data.materials.append(mat)
    tag_runtime_mesh(obj)
    return obj


def add_cylinder(name, location, radius, depth, mat, direction=None, vertices=24, bevel=0.008):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=location)
    obj = bpy.context.object
    obj.name = name
    if direction is not None:
        obj.rotation_mode = "QUATERNION"
        obj.rotation_quaternion = Vector(direction).normalized().to_track_quat("Z", "Y")
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        modifier = obj.modifiers.new("CSG precision edge", "BEVEL")
        modifier.width = bevel
        modifier.segments = 2
        modifier.limit_method = "ANGLE"
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=modifier.name)
    obj.data.materials.append(mat)
    tag_runtime_mesh(obj)
    return obj


def join_objects(objects, name):
    if not objects:
        return None
    ensure_object_mode()
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    result = bpy.context.object
    result.name = name
    tag_runtime_mesh(result)
    return result


def aim(obj, target):
    direction = Vector(target) - obj.location
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = direction.to_track_quat("-Z", "Y")


def add_bake_light(name, kind, location, target, energy, color, *, size=1.0, spot_size=0.75):
    data = bpy.data.lights.new(name=f"{name}_DATA", type=kind)
    data.energy = energy
    data.color = color
    data.use_shadow = True
    if kind == "AREA":
        data.shape = "DISK"
        data.size = size
    elif kind == "SPOT":
        data.spot_size = spot_size
        data.spot_blend = 0.55
        data.shadow_soft_size = max(0.08, size)
    obj = bpy.data.objects.new(name, data)
    get_collection(LIGHTING_COLLECTION).objects.link(obj)
    obj.location = location
    aim(obj, target)
    obj["csgLightingOwner"] = OWNER
    obj["bakeOnly"] = True
    obj["runtimeExclude"] = True
    obj["lightingRole"] = "baked-fixture"
    return obj


def build_visible_rig():
    """Create joined, detailed fixture meshes with a very small draw cost."""

    dark = material("CSG_MAT_dark_honed_stone")
    bronze = material("CSG_MAT_aged_bronze")
    warm_lens = material("CSG_MAT_backlit_paper")
    cool_lens = material("CSG_MAT_teal_data_light")
    rails_dark = []
    rails_bronze = []
    bodies_dark = []
    bodies_bronze = []
    warm = []
    cool = []

    # Two longitudinal tracks serve each side's three exhibition bays.  The
    # second pair gives the central ring a deliberate ceiling rhythm.
    for index, x in enumerate((-10.0, -7.7, 7.7, 10.0), 1):
        rails_dark.append(
            add_box(
                f"{OBJECT_PREFIX}RIG_track_{index:02d}",
                (x, 0.0, 4.91),
                (0.055, 18.2, 0.075),
                dark,
                bevel=0.008,
            )
        )
        rails_bronze.append(
            add_box(
                f"{OBJECT_PREFIX}RIG_track_inlay_{index:02d}",
                (x, 0.0, 4.865),
                (0.018, 18.0, 0.018),
                bronze,
                bevel=0.003,
            )
        )

    # Four quiet cove strips create a continuous technology-museum ceiling
    # datum without turning the room into an evenly lit office.
    for index, (location, scale) in enumerate(
        (
            ((-13.95, 0.0, 5.02), (0.055, 21.4, 0.035)),
            ((13.95, 0.0, 5.02), (0.055, 21.4, 0.035)),
            ((0.0, -10.92, 5.02), (26.8, 0.055, 0.035)),
            ((0.0, 10.92, 5.02), (26.8, 0.055, 0.035)),
        ),
        1,
    ):
        warm.append(add_box(f"{OBJECT_PREFIX}RIG_cove_{index:02d}", location, scale, warm_lens, bevel=0.004))

    # Three adjustable heads per bay.  Cylinders, rear caps, stems and lenses
    # are kept as authored geometry, then joined by material for the runtime.
    bay_centers = (
        ("origin", -1, -6.0, False),
        ("regions", -1, 0.0, True),
        ("craft", -1, 6.0, False),
        ("ai", 1, -6.0, True),
        ("heritage", 1, 0.0, False),
        ("characters", 1, 6.0, False),
    )
    for bay_index, (zone, side, y, is_cool) in enumerate(bay_centers):
        for head_index, dy in enumerate((-1.35, 0.0, 1.35), 1):
            ceiling_x = 10.0 * side
            position = Vector((ceiling_x, y + dy * 0.78, 4.61))
            target = Vector(spot_target(zone, side, y, dy, head_index))
            direction = (target - position).normalized()
            stem_center = Vector((ceiling_x, y + dy * 0.78, 4.78))
            bodies_bronze.append(
                add_cylinder(
                    f"{OBJECT_PREFIX}RIG_stem_{zone}_{head_index}",
                    stem_center,
                    0.035,
                    0.25,
                    bronze,
                    vertices=16,
                    bevel=0.004,
                )
            )
            body_center = position + direction * 0.02
            bodies_dark.append(
                add_cylinder(
                    f"{OBJECT_PREFIX}RIG_body_{zone}_{head_index}",
                    body_center,
                    0.115,
                    0.29,
                    dark,
                    direction=direction,
                    vertices=32,
                    bevel=0.01,
                )
            )
            bodies_bronze.append(
                add_cylinder(
                    f"{OBJECT_PREFIX}RIG_trim_{zone}_{head_index}",
                    position + direction * 0.165,
                    0.123,
                    0.022,
                    bronze,
                    direction=direction,
                    vertices=32,
                    bevel=0.004,
                )
            )
            lens = add_cylinder(
                f"{OBJECT_PREFIX}RIG_lens_{zone}_{head_index}",
                position + direction * 0.179,
                0.098,
                0.012,
                cool_lens if is_cool else warm_lens,
                direction=direction,
                vertices=32,
                bevel=0.002,
            )
            (cool if is_cool else warm).append(lens)

    join_objects(rails_dark, f"{OBJECT_PREFIX}RIG_track_dark")
    join_objects(rails_bronze, f"{OBJECT_PREFIX}RIG_track_bronze")
    join_objects(bodies_dark, f"{OBJECT_PREFIX}RIG_spot_housings")
    join_objects(bodies_bronze, f"{OBJECT_PREFIX}RIG_spot_hardware")
    join_objects(warm, f"{OBJECT_PREFIX}RIG_warm_emitters")
    join_objects(cool, f"{OBJECT_PREFIX}RIG_cool_emitters")


def build_bake_lights():
    warm = (1.0, 0.68, 0.42)
    neutral = (0.78, 0.86, 1.0)
    cool = (0.34, 0.76, 1.0)

    # Continuous cove bounce.  Wide AREA sources give the ceiling, floor and
    # wall corners a stable indirect-light base in the baked atlas.
    coves = (
        ((-13.4, -5.4, 4.95), (-11.4, -5.4, 2.2), 520, warm, 2.8),
        ((-13.4, 0.0, 4.95), (-11.4, 0.0, 2.2), 520, neutral, 2.8),
        ((-13.4, 5.4, 4.95), (-11.4, 5.4, 2.2), 520, warm, 2.8),
        ((13.4, -5.4, 4.95), (11.4, -5.4, 2.2), 500, cool, 2.8),
        ((13.4, 0.0, 4.95), (11.4, 0.0, 2.2), 520, warm, 2.8),
        ((13.4, 5.4, 4.95), (11.4, 5.4, 2.2), 520, warm, 2.8),
        ((-6.0, 10.65, 4.95), (-6.0, 8.7, 1.8), 360, neutral, 2.4),
        ((6.0, 10.65, 4.95), (6.0, 8.7, 1.8), 360, neutral, 2.4),
        ((-6.0, -10.65, 4.95), (-6.0, -8.7, 1.8), 360, warm, 2.4),
        ((6.0, -10.65, 4.95), (6.0, -8.7, 1.8), 360, warm, 2.4),
    )
    for index, (location, target, energy, color, size) in enumerate(coves, 1):
        add_bake_light(
            f"{OBJECT_PREFIX}BAKE_cove_{index:02d}",
            "AREA",
            location,
            target,
            energy,
            color,
            size=size,
        )

    # The 18 physical track heads produce focused pools at furniture and wall
    # displays.  Their light is baked, so the runtime still exports only the
    # established eight no-shadow spots.
    bay_centers = (
        ("origin", -1, -6.0, warm),
        ("regions", -1, 0.0, cool),
        ("craft", -1, 6.0, warm),
        ("ai", 1, -6.0, cool),
        ("heritage", 1, 0.0, warm),
        ("characters", 1, 6.0, warm),
    )
    for zone, side, y, color in bay_centers:
        for head_index, dy in enumerate((-1.35, 0.0, 1.35), 1):
            location = (10.0 * side, y + dy * 0.78, 4.58)
            target = spot_target(zone, side, y, dy, head_index)
            add_bake_light(
                f"{OBJECT_PREFIX}BAKE_spot_{zone}_{head_index}",
                "SPOT",
                location,
                target,
                720 if head_index == 2 else 580,
                color,
                size=0.11,
                spot_size=math.radians(46 if head_index == 2 else 38),
            )

    # Four large soft sources light the central kinetic exhibit and establish
    # soft contact shadows around its plinth.
    for index, (x, y, color) in enumerate(
        ((-3.5, -2.7, warm), (3.5, -2.7, neutral), (-3.5, 2.7, neutral), (3.5, 2.7, warm)),
        1,
    ):
        add_bake_light(
            f"{OBJECT_PREFIX}BAKE_center_{index:02d}",
            "AREA",
            (x, y, 5.05),
            (x * 0.3, y * 0.25, 0.7),
            620,
            color,
            size=1.25,
        )

    # Entry compression remains warmer and slightly darker than the main hall.
    for index, x in enumerate((-1.9, 1.9), 1):
        add_bake_light(
            f"{OBJECT_PREFIX}BAKE_entry_{index:02d}",
            "AREA",
            (x, -9.85, 3.08),
            (x * 0.65, -8.2, 1.1),
            320,
            warm,
            size=0.85,
        )


def configure_world_and_cycles(samples: int, bounces: int):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.view_settings.exposure = 0.2
    world = scene.world or bpy.data.worlds.new("CSG museum world")
    scene.world = world
    world.use_nodes = True
    background = world.node_tree.nodes.get("Background")
    if background:
        background.inputs["Color"].default_value = (0.025, 0.032, 0.045, 1.0)
        background.inputs["Strength"].default_value = 0.035

    # Store final bake configuration now; bake_shell_lightmap temporarily
    # switches the engine to Cycles and restores Eevee for authoring/QA.
    scene["csgBakeSamples"] = samples
    scene["csgBakeBounces"] = bounces
    scene["csgLightingRevision"] = OWNER
    scene["csgLightingStage"] = "rig"


def snapshot_source():
    if not SOURCE.exists() or Path(bpy.data.filepath).resolve() != SOURCE.resolve():
        return None
    SNAPSHOT_DIR.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    destination = SNAPSHOT_DIR / f"{SOURCE.stem}-pre-baked-lighting-{stamp}.blend"
    shutil.copy2(SOURCE, destination)
    return destination


def restore_base_materials(objects):
    for obj in objects:
        for slot in obj.material_slots:
            mat = slot.material
            if mat is None or not mat.name.endswith(MATERIAL_SUFFIX):
                continue
            base_name = str(mat.get("csgLightmapBaseMaterial", mat.name[: -len(MATERIAL_SUFFIX)]))
            base = bpy.data.materials.get(base_name)
            if base is None:
                # A saved baked source can legitimately have no live user of
                # the original palette datablock, allowing Blender to purge it
                # on reopen.  The baked duplicate preserves the authored
                # Principled defaults; rebuild the base by removing only the
                # light-map connection and ownership metadata.
                base = mat.copy()
                base.name = base_name
                if base.use_nodes:
                    tree = base.node_tree
                    shader = tree.nodes.get("Principled BSDF") or next(
                        (node for node in tree.nodes if node.type == "BSDF_PRINCIPLED"),
                        None,
                    )
                    if shader is not None:
                        base_color = shader.inputs.get("Base Color")
                        if base_color is not None:
                            for link in list(base_color.links):
                                tree.links.remove(link)
                    for node_name in (BAKE_NODE, "CSG Lightmap UV"):
                        node = tree.nodes.get(node_name)
                        if node is not None:
                            tree.nodes.remove(node)
                for key in (
                    "csgLightmapOwner",
                    "csgLightmapBaseMaterial",
                    "csgBakedLightmap",
                    "csgBakedLightmapUV",
                ):
                    if key in base:
                        del base[key]
            base.use_fake_user = True
            slot.material = base
    for mat in list(bpy.data.materials):
        if mat.get("csgLightmapOwner") == OWNER:
            bpy.data.materials.remove(mat)


def shell_objects():
    collection = get_collection(ARCHITECTURE_COLLECTION)
    result = [
        obj
        for obj in collection.all_objects
        if obj.type == "MESH"
        and not obj.hide_render
        and not bool(obj.get("runtimeExclude", False))
        and str(obj.get("runtimeAsset", "shell")).lower() in {"shell", "all"}
        and not obj.name.startswith(("ZONE_", "COLLISION_"))
        and obj.data.polygons
        and any(
            slot.material and slot.material.name.removesuffix(MATERIAL_SUFFIX) in BAKED_BASE_MATERIALS
            for slot in obj.material_slots
        )
    ]
    if not result:
        raise RuntimeError("No architecture meshes available for shell light-map bake")
    return sorted(result, key=lambda obj: obj.name)


def duplicate_shell_materials(objects):
    duplicates = {}
    passthrough = {}
    for obj in objects:
        for slot in obj.material_slots:
            base = slot.material
            if base is None:
                continue
            base.use_fake_user = True
            if base.name not in BAKED_BASE_MATERIALS:
                passthrough[base.name] = base
                continue
            duplicate = duplicates.get(base.name)
            if duplicate is None:
                duplicate = base.copy()
                duplicate.name = f"{base.name}{MATERIAL_SUFFIX}"
                duplicate["csgLightmapOwner"] = OWNER
                duplicate["csgLightmapBaseMaterial"] = base.name
                duplicates[base.name] = duplicate
            slot.material = duplicate
    return list(duplicates.values()), list(passthrough.values())


def make_lightmap_uv(objects):
    ensure_object_mode()
    for obj in objects:
        uv = obj.data.uv_layers.get(LIGHTMAP_UV) or obj.data.uv_layers.new(name=LIGHTMAP_UV)
        obj.data.uv_layers.active = uv
        uv.active_render = True
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    # Smart Project keeps connected coplanar faces together.  The generic
    # Lightmap Pack operator boxes every polygon separately (over 40k tiny
    # islands in this scene), which wastes most of a 2K atlas on padding and
    # visibly lowers texel density.  A final multi-object Pack Islands call
    # guarantees one non-overlapping atlas across the complete shell.
    bpy.ops.uv.smart_project(
        angle_limit=math.radians(66.0),
        margin_method="SCALED",
        island_margin=0.0015,
        area_weight=0.25,
        correct_aspect=True,
        scale_to_bounds=False,
    )
    bpy.ops.uv.pack_islands(
        rotate=True,
        rotate_method="ANY",
        scale=True,
        merge_overlap=False,
        margin_method="SCALED",
        margin=0.0035,
    )
    bpy.ops.object.mode_set(mode="OBJECT")


def atlas_identity(size: int):
    if size == 2048:
        return FINAL_ATLAS_NAME, FINAL_ATLAS_FILENAME
    return f"CSG_BAKED_shell_light_preview_{size}", f"csg_baked_shell_light_UASTC_preview_{size}.png"


def remove_old_atlas():
    for image in list(bpy.data.images):
        if image.get("csgLightmapOwner") == OWNER or image.name == FINAL_ATLAS_NAME:
            bpy.data.images.remove(image)


def create_atlas(size: int):
    BAKED_DIR.mkdir(parents=True, exist_ok=True)
    remove_old_atlas()
    atlas_name, atlas_filename = atlas_identity(size)
    image = bpy.data.images.new(atlas_name, width=size, height=size, alpha=False, float_buffer=False)
    image.generated_color = (0.015, 0.018, 0.022, 1.0)
    image.colorspace_settings.name = "sRGB"
    image["csgLightmapOwner"] = OWNER
    image.filepath_raw = str((BAKED_DIR / atlas_filename).resolve())
    image.file_format = "PNG"
    return image, atlas_filename


def attach_bake_target(materials, image):
    for mat in materials:
        mat.use_nodes = True
        nodes = mat.node_tree.nodes
        for node in list(nodes):
            if node.name == BAKE_NODE:
                nodes.remove(node)
        node = nodes.new("ShaderNodeTexImage")
        node.name = BAKE_NODE
        node.label = "Cycles shell irradiance bake target"
        node.image = image
        node.interpolation = "Linear"
        node.extension = "EXTEND"
        nodes.active = node
        node.select = True


def remove_passthrough_bake_targets(materials):
    for mat in materials:
        if not mat.use_nodes:
            continue
        node = mat.node_tree.nodes.get(BAKE_NODE)
        if node:
            mat.node_tree.nodes.remove(node)


def connect_baked_base_color(materials, image, atlas_filename):
    for mat in materials:
        tree = mat.node_tree
        nodes = tree.nodes
        target = nodes.get(BAKE_NODE)
        if target is None:
            raise RuntimeError(f"Missing bake target in {mat.name}")
        target.image = image
        uv = nodes.get("CSG Lightmap UV") or nodes.new("ShaderNodeUVMap")
        uv.name = "CSG Lightmap UV"
        uv.label = "Exported shell light-map UV"
        uv.uv_map = LIGHTMAP_UV
        for link in list(target.inputs["Vector"].links):
            tree.links.remove(link)
        tree.links.new(uv.outputs["UV"], target.inputs["Vector"])
        shader = nodes.get("Principled BSDF")
        if shader is None:
            shader = next((node for node in nodes if node.type == "BSDF_PRINCIPLED"), None)
        if shader is None:
            raise RuntimeError(f"Material {mat.name} has no Principled BSDF")
        base = shader.inputs.get("Base Color")
        for link in list(base.links):
            tree.links.remove(link)
        tree.links.new(target.outputs["Color"], base)
        mat["csgBakedLightmap"] = atlas_filename
        mat["csgBakedLightmapUV"] = LIGHTMAP_UV


def configure_cycles_device(requested: str) -> str:
    if requested == "cpu":
        bpy.context.scene.cycles.device = "CPU"
        return "CPU"
    try:
        preferences = bpy.context.preferences.addons["cycles"].preferences
        preferences.compute_device_type = "OPTIX"
        preferences.get_devices()
        has_optix = False
        for device in preferences.devices:
            use = device.type == "OPTIX"
            device.use = use
            has_optix = has_optix or use
        if has_optix:
            bpy.context.scene.cycles.device = "GPU"
            return "OPTIX"
    except (KeyError, TypeError, RuntimeError) as exc:
        if requested == "optix":
            raise RuntimeError(f"OPTIX was explicitly requested but is unavailable: {exc}") from exc
    if requested == "optix":
        raise RuntimeError("OPTIX was explicitly requested but Blender found no OPTIX device")
    bpy.context.scene.cycles.device = "CPU"
    return "CPU"


def bake_shell_lightmap(size: int, samples: int, bounces: int, margin: int, device: str):
    objects = shell_objects()
    restore_base_materials(objects)
    materials, passthrough_materials = duplicate_shell_materials(objects)
    make_lightmap_uv(objects)
    image, atlas_filename = create_atlas(size)
    attach_bake_target([*materials, *passthrough_materials], image)

    ensure_object_mode()
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]

    scene = bpy.context.scene
    previous_engine = scene.render.engine
    scene.render.engine = "CYCLES"
    resolved_device = configure_cycles_device(device)
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = bounces
    scene.cycles.diffuse_bounces = max(2, min(4, bounces))
    scene.cycles.glossy_bounces = 2
    scene.cycles.transmission_bounces = 2
    scene.cycles.transparent_max_bounces = 4
    scene.render.bake.target = "IMAGE_TEXTURES"
    scene.render.bake.margin = margin
    scene.render.bake.margin_type = "EXTEND"
    scene.render.bake.use_clear = True
    scene.render.bake.use_pass_direct = True
    scene.render.bake.use_pass_indirect = True
    scene.render.bake.use_pass_color = True

    # The eight exported spots and one sun are reserved for moving exhibits
    # and subtle runtime highlights.  Excluding them from the atlas prevents
    # direct light from being counted once in the bake and again in Three.js.
    bake_light_visibility = []
    for light in (obj for obj in bpy.data.objects if obj.type == "LIGHT" and bool(obj.get("bakeOnly", False))):
        bake_light_visibility.append((light, light.hide_render))
        # A previously completed bake stores these lights hidden so ordinary
        # QA renders match the GLB.  Explicitly re-enable them only for Cycles.
        light.hide_render = False

    runtime_light_visibility = []
    for light in (obj for obj in bpy.data.objects if obj.type == "LIGHT" and not bool(obj.get("bakeOnly", False))):
        runtime_light_visibility.append((light, light.hide_render))
        light.hide_render = True

    print(
        f"CSG_BAKE_START objects={len(objects)} materials={len(materials)} "
        f"size={size} samples={samples} bounces={bounces} device={resolved_device}"
    )
    try:
        bpy.ops.object.bake(type="DIFFUSE", uv_layer=LIGHTMAP_UV)
    finally:
        for light, previous_hide_render in runtime_light_visibility:
            light.hide_render = previous_hide_render
        # Once their irradiance is in the atlas, leaving 34 shadow-casting
        # lights active would double-light QA renders and overflow Eevee's
        # shadow atlas.  Runtime export already excludes them; hide them here
        # as well so fixed-camera renders represent the shipped lighting.
        for light, _previous_hide_render in bake_light_visibility:
            light.hide_render = True
        scene.render.engine = previous_engine if previous_engine != "CYCLES" else "BLENDER_EEVEE"

    image.filepath_raw = str((BAKED_DIR / atlas_filename).resolve())
    image.file_format = "PNG"
    image.save()
    connect_baked_base_color(materials, image, atlas_filename)
    remove_passthrough_bake_targets(passthrough_materials)
    scene["csgLightmapAtlas"] = f"textures/baked/{atlas_filename}"
    scene["csgLightmapResolution"] = size
    scene["csgLightmapSamples"] = samples
    scene["csgLightingStage"] = "baked-final" if size == 2048 and samples >= 96 else "baked-preview"
    print(f"CSG_BAKE_COMPLETE atlas={image.filepath_raw}")
    return {
        "objects": len(objects),
        "materials": len(materials),
        "size": size,
        "samples": samples,
        "device": resolved_device,
        "atlas": image.filepath_raw,
    }


def main():
    args = parse_args()
    if Path(bpy.data.filepath).resolve() != SOURCE.resolve():
        raise RuntimeError(f"Open the canonical source before running this pass: {SOURCE}")

    settings = dict(QUALITY[args.quality])
    if args.atlas_size:
        settings["size"] = args.atlas_size
    if args.samples:
        settings["samples"] = args.samples
    if settings["samples"] < 1:
        raise RuntimeError("--samples must be positive")

    snapshot = None if args.no_snapshot else snapshot_source()
    if snapshot:
        print(f"CSG_LIGHTING_SNAPSHOT={snapshot}")

    configure_finish_materials()

    if args.stage in {"rig", "all"}:
        remove_owned_objects()
        build_visible_rig()
        build_bake_lights()
        configure_world_and_cycles(settings["samples"], settings["bounces"])
        print("CSG_LIGHTING_RIG_COMPLETE visibleGroups=6 bakeLights=34")

    bake_result = None
    if args.stage in {"bake", "all"}:
        bake_result = bake_shell_lightmap(**settings, device=args.device)

    if not args.no_save:
        bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE))
        print(f"CSG_LIGHTING_SAVED={SOURCE}")
    print(f"CSG_LIGHTING_COMPLETE stage={args.stage} bake={bake_result}")


if __name__ == "__main__":
    main()
